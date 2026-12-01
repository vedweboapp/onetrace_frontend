"use client";

import * as React from "react";
import {
  ArrowLeft,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Loader2,
  MoreVertical,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import api from "@/core/api/axios";
import { triggerBlobDownload } from "@/shared/mass-actions/mass-action.util";
import {
  createQuotationFolder,
  deleteQuotationFolder,
  fetchQuotationFolders,
  updateQuotationFolder,
} from "@/features/quotations/api/quotation-folder.api";
import { updateQuotationAttachments } from "@/features/quotations/api/quotation.api";
import { moveEntityAttachment } from "@/shared/attachments/move-entity-attachment.util";
import { QUOTATION_PATHS } from "@/features/quotations/api/quotation.paths";
import type { QuotationFolder } from "@/features/quotations/types/quotation-folder.types";
import type { QuotationAttachment, QuotationDetail } from "@/features/quotations/types/quotation.types";
import {
  detailTabBodyClassName,
  detailTabSectionClassName,
  detailTabToolbarClassName,
} from "@/shared/components/layout/detail-tab-layout";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { AppButton, AppModal, DashboardEmptyState } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

export type QuotationAttachmentsTabProps = {
  detail: QuotationDetail;
  onSaved: () => void | Promise<void>;
};

function resolveAttachmentFolderId(
  folder: number | { id?: number; name?: string } | string | null | undefined,
): number | null {
  if (folder == null) return null;
  if (typeof folder === "number") return folder;
  if (typeof folder === "object" && typeof folder.id === "number") return folder.id;
  if (typeof folder === "string") {
    const parsed = Number.parseInt(folder, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(contentType?: string | null, fileName?: string | null) {
  const type = (contentType ?? "").toLowerCase();
  const name = (fileName ?? "").toLowerCase();

  if (type.includes("pdf") || name.endsWith(".pdf")) {
    return <FileText className="size-4 shrink-0 text-red-500" aria-hidden />;
  }
  if (
    type.includes("image") ||
    name.endsWith(".png") ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg") ||
    name.endsWith(".svg")
  ) {
    return <FileImage className="size-4 shrink-0 text-blue-500" aria-hidden />;
  }
  if (
    type.includes("sheet") ||
    type.includes("excel") ||
    type.includes("csv") ||
    name.endsWith(".csv") ||
    name.endsWith(".xlsx") ||
    name.endsWith(".xls")
  ) {
    return <FileSpreadsheet className="size-4 shrink-0 text-emerald-500" aria-hidden />;
  }
  return <File className="size-4 shrink-0 text-slate-400" aria-hidden />;
}

export function QuotationAttachmentsTab({ detail, onSaved }: QuotationAttachmentsTabProps) {
  const t = useTranslations("Dashboard.quotations");
  const tCommon = useTranslations("Dashboard.common.actions");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const urlFolderId = React.useMemo(() => {
    const raw = searchParams.get("folder_id") ?? searchParams.get("folder");
    if (!raw) return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }, [searchParams]);

  const [folders, setFolders] = React.useState<QuotationFolder[]>([]);
  const [foldersLoading, setFoldersLoading] = React.useState(true);
  const [activeFolderId, setActiveFolderIdState] = React.useState<number | null>(urlFolderId);

  // Sync activeFolderId when url searchParam changes
  React.useEffect(() => {
    setActiveFolderIdState(urlFolderId);
  }, [urlFolderId]);

  const setActiveFolderId = React.useCallback(
    (id: number | null) => {
      setActiveFolderIdState(id);
      const params = new URLSearchParams(searchParams.toString());
      if (id != null) {
        params.set("folder_id", String(id));
      } else {
        params.delete("folder_id");
        params.delete("folder");
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  // Folder modal state (create or rename from card)
  const [folderModalOpen, setFolderModalOpen] = React.useState(false);
  const [folderModalMode, setFolderModalMode] = React.useState<"create" | "rename">("create");
  const [editingFolder, setEditingFolder] = React.useState<QuotationFolder | null>(null);
  const [folderNameInput, setFolderNameInput] = React.useState("");
  const [folderModalBusy, setFolderModalBusy] = React.useState(false);

  // Inline folder name edit state (when clicking folder label in toolbar)
  const [isEditingFolderName, setIsEditingFolderName] = React.useState(false);
  const [inlineFolderName, setInlineFolderName] = React.useState("");
  const [folderRenameSaving, setFolderRenameSaving] = React.useState(false);
  const inlineRenameInputRef = React.useRef<HTMLInputElement>(null);

  // Reset inline rename when switching folders
  React.useEffect(() => {
    setIsEditingFolderName(false);
  }, [activeFolderId]);

  React.useEffect(() => {
    if (isEditingFolderName) {
      inlineRenameInputRef.current?.focus();
      inlineRenameInputRef.current?.select();
    }
  }, [isEditingFolderName]);

  function startInlineFolderEdit() {
    if (!activeFolder) return;
    setInlineFolderName(activeFolder.name);
    setIsEditingFolderName(true);
  }

  async function handleSaveInlineFolderName() {
    if (!activeFolder || folderRenameSaving) return;
    const nextName = inlineFolderName.trim();
    if (!nextName) return;
    if (nextName === activeFolder.name) {
      setIsEditingFolderName(false);
      return;
    }
    setFolderRenameSaving(true);
    try {
      await updateQuotationFolder(detail.id, activeFolder.id, nextName);
      toastSuccess(t("folders.updatedToast"));
      setIsEditingFolderName(false);
      await loadFolders();
    } catch (error) {
      toastApiError(error, "Failed to rename folder");
    } finally {
      setFolderRenameSaving(false);
    }
  }

  // Action busy states
  const [uploading, setUploading] = React.useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = React.useState<number | null>(null);

  const loadFolders = React.useCallback(async () => {
    try {
      setFoldersLoading(true);
      const data = await fetchQuotationFolders(detail.id);
      setFolders(data);
    } catch {
      setFolders([]);
    } finally {
      setFoldersLoading(false);
    }
  }, [detail.id]);

  React.useEffect(() => {
    void loadFolders();
  }, [loadFolders]);

  const attachments: QuotationAttachment[] = React.useMemo(() => {
    return ((detail.attachments ?? []) as QuotationAttachment[]).filter(
      (a) => a && (a.file || a.file_name || (a as any).attachment || (a as any).file_url || (a as any).url),
    );
  }, [detail.attachments]);

  // Group files by folder
  const { folderFilesMap, unfiledFiles } = React.useMemo(() => {
    const fMap = new Map<number, QuotationAttachment[]>();
    const unfiled: QuotationAttachment[] = [];

    for (const att of attachments) {
      const fId = resolveAttachmentFolderId(att.folder);
      if (fId != null) {
        const list = fMap.get(fId) ?? [];
        list.push(att);
        fMap.set(fId, list);
      } else {
        unfiled.push(att);
      }
    }
    return { folderFilesMap: fMap, unfiledFiles: unfiled };
  }, [attachments]);

  const activeFolder = React.useMemo(() => {
    if (activeFolderId == null) return null;
    return folders.find((f) => f.id === activeFolderId) ?? null;
  }, [folders, activeFolderId]);

  // Stable ref for setActiveFolderId to prevent changing dependency lengths or stale closures
  const setActiveFolderIdRef = React.useRef(setActiveFolderId);
  setActiveFolderIdRef.current = setActiveFolderId;

  // Drag and drop states
  const [isDraggingOver, setIsDraggingOver] = React.useState(false);
  const [dragOverFolderId, setDragOverFolderId] = React.useState<number | null>(null);
  const dragCounterRef = React.useRef(0);

  // If active folder was deleted externally, navigate back to root
  React.useEffect(() => {
    if (activeFolderId != null && !foldersLoading && folders.length > 0) {
      const exists = folders.some((f) => f.id === activeFolderId);
      if (!exists) {
        setActiveFolderIdRef.current(null);
      }
    }
  }, [activeFolderId, foldersLoading, folders]);

  function openCreateFolderModal() {
    setFolderModalMode("create");
    setEditingFolder(null);
    setFolderNameInput("");
    setFolderModalOpen(true);
  }

  function openRenameFolderModal(folder: QuotationFolder) {
    setFolderModalMode("rename");
    setEditingFolder(folder);
    setFolderNameInput(folder.name);
    setFolderModalOpen(true);
  }

  async function handleFolderModalSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const name = folderNameInput.trim();
    if (!name || folderModalBusy) return;

    setFolderModalBusy(true);
    try {
      if (folderModalMode === "create") {
        await createQuotationFolder(detail.id, name);
        toastSuccess(t("folders.createdToast"));
      } else if (editingFolder) {
        await updateQuotationFolder(detail.id, editingFolder.id, name);
        toastSuccess(t("folders.updatedToast"));
      }
      setFolderModalOpen(false);
      await loadFolders();
    } catch (error) {
      toastApiError(error, "Failed to save folder");
    } finally {
      setFolderModalBusy(false);
    }
  }

  async function handleDeleteFolder(folder: QuotationFolder) {
    if (!window.confirm(t("folders.deleteConfirm"))) return;
    try {
      await deleteQuotationFolder(detail.id, folder.id);
      toastSuccess(t("folders.deletedToast"));
      if (activeFolderId === folder.id) {
        setActiveFolderId(null);
      }
      await loadFolders();
    } catch (error) {
      toastApiError(error, "Failed to delete folder");
    }
  }

  function triggerFileInput() {
    fileInputRef.current?.click();
  }

  async function handleFileUpload(
    files: FileList | File[] | null,
    targetFolderId: number | null = activeFolderId,
  ) {
    if (!files || files.length === 0 || uploading) return;
    const fileList = Array.from(files);
    if (fileInputRef.current) fileInputRef.current.value = "";

    setUploading(true);
    try {
      const refs = fileList.map((file) => ({
        file,
        folder: targetFolderId,
      }));
      await updateQuotationAttachments(detail.id, refs, { folderId: targetFolderId });
      toastSuccess(t("attachmentsTab.uploadedToast"));
      await onSaved();
    } catch (error) {
      toastApiError(error, t("attachmentsTab.uploadError"));
    } finally {
      setUploading(false);
    }
  }

  const [movingAttachmentId, setMovingAttachmentId] = React.useState<number | null>(null);
  const [pendingMoveAttachment, setPendingMoveAttachment] =
    React.useState<QuotationAttachment | null>(null);
  const [pendingCopyAttachment, setPendingCopyAttachment] =
    React.useState<QuotationAttachment | null>(null);
  const [copyingAttachment, setCopyingAttachment] = React.useState(false);

  const handleMoveAttachment = React.useCallback(
    async (attachmentId: number, targetFolderId: number | null) => {
      if (movingAttachmentId != null) return;
      setMovingAttachmentId(attachmentId);
      try {
        await moveEntityAttachment(
          QUOTATION_PATHS.detail(detail.id),
          attachmentId,
          targetFolderId,
        );
        toastSuccess(t("attachmentsTab.movedToast"));
        await onSaved();
      } catch (error) {
        toastApiError(error, t("attachmentsTab.moveError"));
      } finally {
        setMovingAttachmentId(null);
      }
    },
    [detail.id, movingAttachmentId, onSaved, t],
  );

  const handleCopyAttachment = React.useCallback(
    async (attachment: QuotationAttachment, targetFolderId: number | null) => {
      const url =
        attachment.file ||
        attachment.file_url ||
        attachment.attachment ||
        attachment.url ||
        "";
      const name =
        attachment.file_name ||
        (typeof attachment.file === "string"
          ? attachment.file.split("/").pop()
          : null) ||
        "attachment";
      if (!url || copyingAttachment) return;
      setCopyingAttachment(true);
      try {
        // Fetch file as blob
        const res = await api.get<Blob>(url, { responseType: "blob" });
        const blob = res.data;
        const fileInit: FilePropertyBag = { type: blob.type || "application/octet-stream" };
        const file = new globalThis.File([blob], name, fileInit);
        await updateQuotationAttachments(
          detail.id,
          [{ file, folder: targetFolderId ?? undefined }],
          { folderId: targetFolderId },
        );
        toastSuccess("File copied successfully");
        await onSaved();
      } catch (error) {
        toastApiError(error, "Failed to copy file");
      } finally {
        setCopyingAttachment(false);
      }
    },
    [copyingAttachment, detail.id, onSaved],
  );

  const handleContainerDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current += 1;
    if (e.dataTransfer.types.includes("Files") || e.dataTransfer.types.includes("application/json")) {
      setIsDraggingOver(true);
    }
  };

  const handleContainerDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDraggingOver(false);
    }
  };

  const handleContainerDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleContainerDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);
    setDragOverFolderId(null);

    const rawData = e.dataTransfer.getData("application/json");
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        if (typeof parsed.attachmentId === "number") {
          void handleMoveAttachment(parsed.attachmentId, activeFolderId);
          return;
        }
      } catch {
        // Ignore JSON parse error and continue to file drop
      }
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFileUpload(e.dataTransfer.files, activeFolderId);
    }
  };

  const handleFolderDragEnter = (e: React.DragEvent, folderId: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverFolderId(folderId);
  };

  const handleFolderDragOver = (e: React.DragEvent, folderId: number) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (dragOverFolderId !== folderId) {
      setDragOverFolderId(folderId);
    }
  };

  const handleFolderDragLeave = (e: React.DragEvent, folderId: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragOverFolderId === folderId) {
      setDragOverFolderId(null);
    }
  };

  const handleFolderDrop = (e: React.DragEvent, folderId: number) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);
    setDragOverFolderId(null);

    const rawData = e.dataTransfer.getData("application/json");
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData);
        if (typeof parsed.attachmentId === "number") {
          void handleMoveAttachment(parsed.attachmentId, folderId);
          return;
        }
      } catch {
        // Ignore JSON parse error and continue to file drop
      }
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFileUpload(e.dataTransfer.files, folderId);
    }
  };

  async function handleDeleteAttachment(attachmentId?: number) {
    if (attachmentId == null || deletingAttachmentId != null) return;
    setDeletingAttachmentId(attachmentId);
    try {
      await updateQuotationAttachments(detail.id, [{ id: attachmentId, is_deleted: true }]);
      toastSuccess(t("attachmentsTab.deletedToast"));
      await onSaved();
    } catch (error) {
      toastApiError(error, t("attachmentsTab.deleteError"));
    } finally {
      setDeletingAttachmentId(null);
    }
  }

  const displayedFiles = activeFolderId != null
    ? (folderFilesMap.get(activeFolderId) ?? [])
    : unfiledFiles;

  const totalAttachmentsCount = attachments.length;
  const isEverythingEmpty = !foldersLoading && folders.length === 0 && totalAttachmentsCount === 0;

  return (
    <div className={detailTabBodyClassName}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => void handleFileUpload(e.target.files)}
      />

      <section
        className={cn(
          detailTabSectionClassName,
          "relative min-h-[360px] transition-all",
          isDraggingOver && "ring-2 ring-dashed ring-[color:var(--dash-accent,#111111)] ring-offset-2",
        )}
        onDragEnter={handleContainerDragEnter}
        onDragOver={handleContainerDragOver}
        onDragLeave={handleContainerDragLeave}
        onDrop={handleContainerDrop}
      >
        {/* Full drag overlay when dragging files over root/section */}
        {isDraggingOver && dragOverFolderId == null && (
          <div className="pointer-events-none absolute inset-0 z-20 rounded-xl border-2 border-dashed border-[color:var(--dash-accent,#111111)] bg-[color:var(--dash-accent,#111111)]/[0.04]" />
        )}

        {/* Uploading loading overlay */}
        {uploading && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-xl bg-white/70 backdrop-blur-sm dark:bg-slate-900/70">
            <Loader2 className="size-8 animate-spin text-[color:var(--dash-accent,#111111)]" />
            <span className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              Uploading files…
            </span>
          </div>
        )}

        {/* Navigation Toolbar */}
        <div className={detailTabToolbarClassName}>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {activeFolderId != null ? (
              <button
                type="button"
                onClick={() => setActiveFolderId(null)}
                title={t("folders.backToFolders")}
                aria-label={t("folders.backToFolders")}
                className="inline-flex size-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <ArrowLeft className="size-4" />
                <span className="sr-only">{t("folders.backToFolders")}</span>
              </button>
            ) : null}

            <div className="flex items-center gap-2 truncate">
              {activeFolder ? (
                <>
                  <Folder className="size-4 shrink-0 fill-[color:var(--dash-accent,#111111)] text-[color:var(--dash-accent,#111111)]" />
                  {isEditingFolderName ? (
                    <div className="flex items-center gap-1">
                      <input
                        ref={inlineRenameInputRef}
                        type="text"
                        value={inlineFolderName}
                        disabled={folderRenameSaving}
                        onChange={(e) => setInlineFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void handleSaveInlineFolderName();
                          } else if (e.key === "Escape") {
                            e.preventDefault();
                            setIsEditingFolderName(false);
                          }
                        }}
                        className="h-7 min-w-[120px] max-w-[220px] rounded border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={folderRenameSaving || !inlineFolderName.trim()}
                        onClick={() => void handleSaveInlineFolderName()}
                        className="inline-flex size-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:bg-emerald-950/50 dark:text-emerald-400"
                        title="Save"
                      >
                        {folderRenameSaving ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          <Check className="size-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={folderRenameSaving}
                        onClick={() => setIsEditingFolderName(false)}
                        className="inline-flex size-6 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                        title="Cancel"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={startInlineFolderEdit}
                      className="group/folder-name inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                      title={tCommon("edit")}
                    >
                      <span className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {activeFolder.name}
                      </span>
                      <Pencil className="size-3 text-slate-400 opacity-0 transition group-hover/folder-name:opacity-100 dark:text-slate-500" />
                    </button>
                  )}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    {displayedFiles.length}
                  </span>
                </>
              ) : (
                <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {t("attachmentsTab.title")}
                </span>
              )}
            </div>
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-2">
            {activeFolder ? (
              <>
                <button
                  type="button"
                  onClick={() => void handleDeleteFolder(activeFolder)}
                  title={t("folders.deleteFolder")}
                  className="inline-flex size-8 items-center justify-center rounded-lg bg-transparent text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                >
                  <Trash2 className="size-4" />
                  <span className="sr-only">{t("folders.deleteFolder")}</span>
                </button>
                <AppButton
                  type="button"
                  size="sm"
                  disabled={uploading}
                  onClick={triggerFileInput}
                  className="gap-1.5 text-xs"
                >
                  <Upload className="size-3.5" />
                  <span>{uploading ? "Uploading…" : t("folders.uploadToFolder")}</span>
                </AppButton>
              </>
            ) : (
              <>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openCreateFolderModal}
                  className="gap-1.5 text-xs"
                >
                  <FolderPlus className="size-3.5" />
                  <span>{t("folders.newFolder")}</span>
                </AppButton>
                <AppButton
                  type="button"
                  size="sm"
                  disabled={uploading}
                  onClick={triggerFileInput}
                  className="gap-1.5 text-xs"
                >
                  <Upload className="size-3.5" />
                  <span>{uploading ? "Uploading…" : t("attachmentsTab.addFiles")}</span>
                </AppButton>
              </>
            )}
          </div>
        </div>

        {/* Root view: show Folders Grid and Unfiled Files */}
        {activeFolderId == null && (
          <div className="space-y-6">
            {/* Folders Section */}
            {folders.length > 0 && (
              <div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 p-4">
                  {folders.map((folder) => {
                    const count = folderFilesMap.get(folder.id)?.length ?? 0;
                    return (
                      <div
                        key={folder.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveFolderId(folder.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setActiveFolderId(folder.id);
                          }
                        }}
                        onDragEnter={(e) => handleFolderDragEnter(e, folder.id)}
                        onDragOver={(e) => handleFolderDragOver(e, folder.id)}
                        onDragLeave={(e) => handleFolderDragLeave(e, folder.id)}
                        onDrop={(e) => handleFolderDrop(e, folder.id)}
                        className={cn(
                          "group relative flex flex-col items-center justify-between rounded-xl bg-transparent p-3 transition duration-150",
                          "hover:bg-slate-100/60 dark:hover:bg-slate-800/40",
                          "cursor-pointer text-center",
                          dragOverFolderId === folder.id && [
                            "ring-2 ring-[color:var(--dash-accent,#111111)] bg-[color:var(--dash-accent,#111111)]/10 scale-105 shadow-md",
                          ],
                        )}
                      >
                        {/* Folder action controls in top-right corner */}
                        <div
                          className="absolute right-1 top-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRenameFolderModal(folder);
                            }}
                            title={t("folders.renameFolder")}
                            className="inline-flex size-6 items-center justify-center rounded-md bg-transparent text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700/60 dark:hover:text-slate-200"
                          >
                            <Edit3 className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteFolder(folder);
                            }}
                            title={t("folders.deleteFolder")}
                            className="inline-flex size-6 items-center justify-center rounded-md bg-transparent text-slate-400 hover:bg-rose-100/60 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>

                        {/* Big Fill Folder with dynamic appearance color */}
                        <div className="flex w-full items-center justify-center pt-2 pb-1">
                          <Folder
                            className="size-16 sm:size-20 fill-[color:var(--dash-accent,#111111)] text-[color:var(--dash-accent,#111111)] drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
                            strokeWidth={1}
                          />
                        </div>

                        {/* Folder Title at the bottom of the folder */}
                        <div className="mt-2 w-full min-w-0">
                          <p
                            className="truncate text-sm font-semibold text-slate-800 transition-colors group-hover:text-[color:var(--dash-accent,#111111)] dark:text-slate-100"
                            title={folder.name}
                          >
                            {folder.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
                            {count === 1 ? "1 file" : `${count} files`}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Unfiled Files Section */}
            {unfiledFiles.length > 0 && (
              <div className="pt-1">
                <div className="mb-2 flex items-center justify-between px-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {folders.length > 0 ? t("folders.rootFiles") : t("attachmentsTab.title")} ({unfiledFiles.length})
                  </h3>
                </div>

                <div className="divide-y-0">
                  {unfiledFiles.map((att, idx) => (
                    <AttachmentRowItem
                      key={att.id ?? `unfiled-${idx}`}
                      attachment={att}
                      onDelete={() => void handleDeleteAttachment(att.id)}
                      deleting={deletingAttachmentId === att.id}
                      onMoveTo={() => setPendingMoveAttachment(att)}
                      onCopyTo={() => setPendingCopyAttachment(att)}
                      isPendingMove={pendingMoveAttachment?.id === att.id}
                      tDownload={t("attachmentsTab.download")}
                      tRemove={t("attachmentsTab.remove")}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Everything is empty */}
            {isEverythingEmpty && (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/90 py-16 text-center dark:border-slate-800/90">
                <Folder className="size-16 fill-[color:var(--dash-accent,#111111)] text-[color:var(--dash-accent,#111111)] opacity-80" strokeWidth={1} />
                <h3 className="mt-4 text-base font-semibold text-slate-800 dark:text-slate-100">
                  {t("attachmentsTab.emptyTitle")}
                </h3>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  {t("attachmentsTab.emptyDescription")}
                </p>
                <div className="mt-5 flex items-center justify-center gap-6">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={triggerFileInput}
                    className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-sm font-medium text-[color:var(--dash-accent,#111111)] underline underline-offset-4 hover:opacity-80 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="size-4" />
                    <span>{uploading ? "Uploading…" : t("attachmentsTab.addFiles")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={openCreateFolderModal}
                    className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-sm font-medium text-slate-600 underline underline-offset-4 hover:opacity-80 transition-opacity cursor-pointer dark:text-slate-400"
                  >
                    <FolderPlus className="size-4" />
                    <span>{t("folders.newFolder")}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Inside a folder: show ONLY the files of this folder */}
        {activeFolderId != null && (
          <div className="p-4">
            {displayedFiles.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-14 text-center dark:border-slate-800">
                <Folder className="size-16 fill-[color:var(--dash-accent,#111111)] text-[color:var(--dash-accent,#111111)] opacity-80" strokeWidth={1} />
                <p className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
                  {t("folders.emptyFolder")}
                </p>
                <div className="mt-4">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={triggerFileInput}
                    className="inline-flex items-center gap-1.5 bg-transparent border-0 p-0 text-sm font-medium text-[color:var(--dash-accent,#111111)] underline underline-offset-4 hover:opacity-80 transition-opacity cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="size-4" />
                    <span>{uploading ? "Uploading…" : t("folders.uploadToFolder")}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y-0">
                {displayedFiles.map((att, idx) => (
                  <AttachmentRowItem
                    key={att.id ?? `folder-file-${idx}`}
                    attachment={att}
                    onDelete={() => void handleDeleteAttachment(att.id)}
                    deleting={deletingAttachmentId === att.id}
                    onMoveTo={() => setPendingMoveAttachment(att)}
                    onCopyTo={() => setPendingCopyAttachment(att)}
                    isPendingMove={pendingMoveAttachment?.id === att.id}
                    tDownload={t("attachmentsTab.download")}
                    tRemove={t("attachmentsTab.remove")}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Create / Rename Folder Modal */}
      <AppModal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title={
          folderModalMode === "create"
            ? t("folders.createFolder")
            : t("folders.renameFolder")
        }
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={folderModalBusy}
              onClick={() => setFolderModalOpen(false)}
            >
              {tCommon("cancel")}
            </AppButton>
            <AppButton
              type="button"
              size="sm"
              disabled={folderModalBusy || !folderNameInput.trim()}
              onClick={() => void handleFolderModalSubmit()}
            >
              {folderModalBusy
                ? "Saving…"
                : folderModalMode === "create"
                  ? t("folders.createFolder")
                  : tCommon("save")}
            </AppButton>
          </div>
        }
      >
        <form onSubmit={(e) => void handleFolderModalSubmit(e)} className="space-y-3 py-1">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {t("folders.folderName")}
          </label>
          <input
            type="text"
            autoFocus
            value={folderNameInput}
            onChange={(e) => setFolderNameInput(e.target.value)}
            placeholder={t("folders.folderNamePlaceholder")}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-[color:var(--dash-accent,#0284c7)] focus:ring-1 focus:ring-[color:var(--dash-accent,#0284c7)] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </form>
      </AppModal>

      {pendingMoveAttachment ? (
        <div className="fixed bottom-6 right-6 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPendingMoveAttachment(null)}
            title="Cancel move"
            aria-label="Cancel move"
            className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
          <AppButton
            type="button"
            disabled={movingAttachmentId != null || pendingMoveAttachment.id == null}
            onClick={async () => {
              if (pendingMoveAttachment.id == null) return;
              await handleMoveAttachment(
                pendingMoveAttachment.id,
                activeFolder?.id ?? null,
              );
              setPendingMoveAttachment(null);
            }}
            title="Paste here (Move)"
            aria-label="Paste here"
            className="size-11 rounded-full p-0 shadow-lg"
          >
            {movingAttachmentId != null ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <ClipboardPaste className="size-5" />
            )}
          </AppButton>
        </div>
      ) : null}

      {pendingCopyAttachment ? (
        <div className="fixed bottom-6 right-6 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPendingCopyAttachment(null)}
            title="Cancel copy"
            aria-label="Cancel copy"
            className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
          <AppButton
            type="button"
            disabled={copyingAttachment}
            onClick={async () => {
              await handleCopyAttachment(pendingCopyAttachment, activeFolder?.id ?? null);
              setPendingCopyAttachment(null);
            }}
            title="Paste here (Copy)"
            aria-label="Paste copy here"
            className="size-11 rounded-full p-0 shadow-lg"
          >
            {copyingAttachment ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <Copy className="size-5" />
            )}
          </AppButton>
        </div>
      ) : null}
    </div>
  );
}

async function downloadAttachmentFile(url: string, filename: string) {
  // 1. Try axios api.get with responseType: 'blob'
  try {
    const res = await api.get<Blob>(url, { responseType: "blob" });
    if (res.data) {
      triggerBlobDownload(res.data, filename);
      return;
    }
  } catch {
    // continue to fetch candidates
  }

  // 2. Try fetch with relative path if /backend/media/ or /media/ to avoid CORS
  const candidateUrls: string[] = [];
  try {
    const parsed = new URL(url, typeof window !== "undefined" ? window.location.href : undefined);
    if (parsed.pathname.startsWith("/backend/media/") || parsed.pathname.startsWith("/media/")) {
      candidateUrls.push(`${parsed.pathname}${parsed.search}`);
    }
  } catch {
    // ignore
  }
  candidateUrls.push(url);

  for (const candidate of candidateUrls) {
    try {
      const res = await fetch(candidate);
      if (res.ok) {
        const blob = await res.blob();
        triggerBlobDownload(blob, filename);
        return;
      }
    } catch {
      // try next
    }
  }

  // 3. Fallback: anchor click or open in window
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    window.open(url, "_blank");
  }
}

function AttachmentRowItem({
  attachment,
  onDelete,
  deleting,
  onMoveTo,
  onCopyTo,
  isPendingMove,
  tDownload,
  tRemove,
}: {
  attachment: QuotationAttachment;
  onDelete: () => void;
  deleting: boolean;
  onMoveTo: () => void;
  onCopyTo: () => void;
  isPendingMove?: boolean;
  tDownload: string;
  tRemove: string;
}) {
  const [downloading, setDownloading] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!menuOpen) return;
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const url =
    attachment.file ||
    attachment.file_url ||
    attachment.attachment ||
    attachment.url ||
    "#";
  const name =
    attachment.file_name ||
    (typeof attachment.file === "string" ? attachment.file.split("/").pop() : null) ||
    "Attachment";
  const sizeText = formatFileSize(attachment.file_size);
  const createdDate = attachment.created_at
    ? new Date(attachment.created_at).toLocaleDateString()
    : null;

  async function handleDownload() {
    if (downloading || !url || url === "#") return;
    setDownloading(true);
    try {
      await downloadAttachmentFile(url, name);
    } catch {
      window.open(url, "_blank");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      draggable={attachment.id != null}
      onDragStart={(e) => {
        if (attachment.id != null) {
          e.dataTransfer.setData(
            "application/json",
            JSON.stringify({ attachmentId: attachment.id, name }),
          );
          e.dataTransfer.effectAllowed = "move";
        }
      }}
      className={cn(
        "group flex items-center justify-between gap-3 border-b border-slate-200/80 px-2 py-2 transition-colors hover:bg-slate-50/70 dark:border-slate-800/80 dark:hover:bg-slate-800/40",
        attachment.id != null && "cursor-grab active:cursor-grabbing",
        isPendingMove && "bg-blue-50/50 dark:bg-blue-950/20",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {getFileIcon(attachment.content_type_value, name)}
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
          <a
            draggable={false}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-xs sm:text-sm font-medium text-slate-800 hover:text-[color:var(--dash-accent,#0284c7)] hover:underline dark:text-slate-100"
          >
            {name}
          </a>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-slate-500">
            {sizeText !== "—" ? <span>{sizeText}</span> : null}
            {sizeText !== "—" && createdDate ? <span>•</span> : null}
            {createdDate ? <span>{createdDate}</span> : null}
          </div>
        </div>
      </div>

      <div
        className={cn(
          "flex shrink-0 items-center gap-1 transition-opacity group-hover:opacity-100",
          menuOpen ? "opacity-100" : "opacity-80",
        )}
      >
        <button
          type="button"
          disabled={deleting}
          onClick={onDelete}
          title={tRemove}
          className="inline-flex size-7 items-center justify-center rounded text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
        >
          <Trash2 className="size-3.5" />
        </button>
        {attachment.id != null || url !== "#" ? (
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              title="More actions"
              className="inline-flex size-7 items-center justify-center rounded text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <MoreVertical className="size-3.5" />
            </button>
            {menuOpen ? (
              <div className="absolute right-0 top-8 z-20 min-w-[140px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {url !== "#" ? (
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={() => {
                      setMenuOpen(false);
                      void handleDownload();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {downloading ? (
                      <Loader2 className="size-3.5 animate-spin text-[color:var(--dash-accent,#0284c7)]" />
                    ) : (
                      <Download className="size-3.5 text-slate-500 dark:text-slate-400" />
                    )}
                    <span>{tDownload}</span>
                  </button>
                ) : null}
                {attachment.id != null ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onMoveTo();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <FolderInput className="size-3.5 text-slate-500 dark:text-slate-400" />
                    <span>Move to</span>
                  </button>
                ) : null}
                {url !== "#" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onCopyTo();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Copy className="size-3.5 text-slate-500 dark:text-slate-400" />
                    <span>Copy to</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
