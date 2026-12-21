"use client";

import { RelatedSectionHeaderActions } from "@/shared/components/entity/related-list-slots";
import * as React from "react";
import {
  ArrowLeft,
  Check,
  File,
  Folder,
  FolderPlus,
  Loader2,
  Pencil,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import api from "@/core/api/axios";
import {
  createPurchaseReceiveFolder,
  deletePurchaseReceiveFolder,
  fetchPurchaseReceiveFolders,
  updatePurchaseReceiveAttachments,
  updatePurchaseReceiveFolder,
} from "@/features/purchase-receives/api/purchase-receive.api";
import { moveEntityAttachment } from "@/shared/attachments/move-entity-attachment.util";
import { SelectAttachmentDestinationModal } from "@/shared/attachments/select-attachment-destination-modal";
import { EntityAttachmentsLibraryRoot } from "@/shared/attachments/entity-attachments-library-root";
import { EntityAttachmentsFilesTable } from "@/shared/attachments/entity-attachments-files-table";
import { EntityAttachmentDragMovePanel } from "@/shared/attachments/entity-attachment-drag-move-panel";
import { PURCHASE_RECEIVE_PATHS } from "@/features/purchase-receives/api/purchase-receive.paths";
import type { PurchaseReceiveFolder } from "@/features/purchase-receives/types/purchase-receive-folder.types";
import type { PurchaseReceiveDetail } from "@/features/purchase-receives/types/purchase-receive.types";
import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";
import {
  detailTabBodyClassName,
  detailTabSectionClassName,
  detailTabToolbarClassName,
} from "@/shared/components/layout/detail-tab-layout";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { AppButton, AppModal } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

export type PurchaseReceiveAttachmentsTabProps = {
  detail: PurchaseReceiveDetail;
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


export function PurchaseReceiveAttachmentsTab({ detail, onSaved }: PurchaseReceiveAttachmentsTabProps) {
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

  const [folders, setFolders] = React.useState<PurchaseReceiveFolder[]>([]);
  const [foldersLoading, setFoldersLoading] = React.useState(true);
  const [libraryFiles, setLibraryFiles] = React.useState<EntityAttachment[]>([]);
  const [libraryReady, setLibraryReady] = React.useState(false);
  const [libraryRootFiles, setLibraryRootFiles] = React.useState<EntityAttachment[]>([]);
  const [activeFolderId, setActiveFolderIdState] = React.useState<number | null>(urlFolderId);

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

  const setActiveFolderIdRef = React.useRef(setActiveFolderId);
  setActiveFolderIdRef.current = setActiveFolderId;

  // Folder modal state
  const [folderModalOpen, setFolderModalOpen] = React.useState(false);
  const [folderModalMode, setFolderModalMode] = React.useState<"create" | "rename">("create");
  const [editingFolder, setEditingFolder] = React.useState<PurchaseReceiveFolder | null>(null);
  const [folderNameInput, setFolderNameInput] = React.useState("");
  const [folderModalBusy, setFolderModalBusy] = React.useState(false);

  // Inline folder rename state
  const [isEditingFolderName, setIsEditingFolderName] = React.useState(false);
  const [inlineFolderName, setInlineFolderName] = React.useState("");
  const [folderRenameSaving, setFolderRenameSaving] = React.useState(false);
  const inlineRenameInputRef = React.useRef<HTMLInputElement>(null);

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
      await updatePurchaseReceiveFolder(detail.id, activeFolder.id, nextName);
      toastSuccess(t("folders.updatedToast"));
      setIsEditingFolderName(false);
      await loadFolders();
    } catch (error) {
      toastApiError(error, "Failed to rename folder");
    } finally {
      setFolderRenameSaving(false);
    }
  }

  const [uploading, setUploading] = React.useState(false);
  const [deletingAttachmentId, setDeletingAttachmentId] = React.useState<number | null>(null);
  const [isDraggingOver, setIsDraggingOver] = React.useState(false);
  const [dragOverFolderId, setDragOverFolderId] = React.useState<number | null>(null);
  const [isDraggingAttachment, setIsDraggingAttachment] = React.useState(false);
  const [dragMoveTargetId, setDragMoveTargetId] = React.useState<number | null | undefined>(undefined);
  const dragCounterRef = React.useRef(0);

  const loadFolders = React.useCallback(async () => {
    try {
      setFoldersLoading(true);
      const data = await fetchPurchaseReceiveFolders(detail.id);
      setFolders(data.folders as PurchaseReceiveFolder[]);
      setLibraryFiles(data.files);
      setLibraryRootFiles(data.rootFiles);
      setLibraryReady(true);
    } catch {
      setFolders([]);
      setLibraryFiles([]);
      setLibraryRootFiles([]);
    } finally {
      setFoldersLoading(false);
    }
  }, [detail.id]);

  React.useEffect(() => {
    void loadFolders();
  }, [loadFolders, detail.attachments]);

  const attachments: EntityAttachment[] = React.useMemo(() => {
    const source = (libraryReady ? libraryFiles : ((detail.attachments ?? []) as EntityAttachment[])) as EntityAttachment[];
    return source.filter(
      (a) => a && (a.file || a.file_name || (a as any).attachment || (a as any).file_url || (a as any).url),
    );
  }, [detail.attachments, libraryFiles, libraryReady]);

  const { folderFilesMap, unfiledFiles } = React.useMemo(() => {
    const fMap = new Map<number, EntityAttachment[]>();
    const unfiled: EntityAttachment[] = [];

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

  function openRenameFolderModal(folder: PurchaseReceiveFolder) {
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
        await createPurchaseReceiveFolder(detail.id, name);
        toastSuccess(t("folders.createdToast"));
      } else if (editingFolder) {
        await updatePurchaseReceiveFolder(detail.id, editingFolder.id, name);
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

  async function handleDeleteFolder(folder: PurchaseReceiveFolder) {
    if (!window.confirm(t("folders.deleteConfirm"))) return;
    try {
      await deletePurchaseReceiveFolder(detail.id, folder.id);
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
      await updatePurchaseReceiveAttachments(detail.id, refs, { folderId: targetFolderId });
      toastSuccess(t("attachmentsTab.uploadedToast"));
      await onSaved();
    } catch (error) {
      toastApiError(error, t("attachmentsTab.uploadError"));
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAttachment(attachmentId?: number) {
    if (attachmentId == null || deletingAttachmentId != null) return;
    setDeletingAttachmentId(attachmentId);
    try {
      await updatePurchaseReceiveAttachments(detail.id, [{ id: attachmentId, is_deleted: true }]);
      toastSuccess(t("attachmentsTab.deletedToast"));
      await onSaved();
    } catch (error) {
      toastApiError(error, t("attachmentsTab.deleteError"));
    } finally {
      setDeletingAttachmentId(null);
    }
  }

  const [movingAttachmentId, setMovingAttachmentId] = React.useState<number | null>(null);
  const [pendingMoveAttachment, setPendingMoveAttachment] =
    React.useState<EntityAttachment | null>(null);
  const [pendingCopyAttachment, setPendingCopyAttachment] =
    React.useState<EntityAttachment | null>(null);
  const [copyingAttachment, setCopyingAttachment] = React.useState(false);

  const handleMoveAttachment = React.useCallback(
    async (attachmentId: number, targetFolderId: number | null) => {
      if (movingAttachmentId != null) return;
      setMovingAttachmentId(attachmentId);
      try {
        await moveEntityAttachment(
          PURCHASE_RECEIVE_PATHS.detail(detail.id),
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
    async (attachment: EntityAttachment, targetFolderId: number | null) => {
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
        await updatePurchaseReceiveAttachments(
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
    const types = Array.from(e.dataTransfer.types);
    const isInternalMove = types.includes("application/json");
    // Upload overlay only for OS file drops — not internal attachment moves.
    if (!isInternalMove && types.includes("Files")) {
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
    e.dataTransfer.dropEffect = "copy";
  };

  const handleContainerDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);
    setDragOverFolderId(null);
    setIsDraggingAttachment(false);
    setDragMoveTargetId(undefined);

    const rawData = e.dataTransfer.getData("application/json");
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData) as { attachmentId?: unknown };
        if (typeof parsed.attachmentId === "number") {
          void handleMoveAttachment(parsed.attachmentId, activeFolderId);
          return;
        }
      } catch {
        // fall through to OS file upload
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
    setIsDraggingAttachment(false);
    setDragMoveTargetId(undefined);

    // Inward move: internal attachment drag → into folder
    const rawData = e.dataTransfer.getData("application/json");
    if (rawData) {
      try {
        const parsed = JSON.parse(rawData) as { attachmentId?: unknown };
        if (typeof parsed.attachmentId === "number") {
          void handleMoveAttachment(parsed.attachmentId, folderId);
          return;
        }
      } catch {
        // Not an internal drag — fall through to file upload
      }
    }

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFileUpload(e.dataTransfer.files, folderId);
    }
  };

  const handleDragMoveTargetEnter = (e: React.DragEvent, folderId: number | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDragMoveTargetId(folderId);
  };

  const handleDragMoveTargetOver = (e: React.DragEvent, folderId: number | null) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (dragMoveTargetId !== folderId) {
      setDragMoveTargetId(folderId);
    }
  };

  const handleDragMoveTargetLeave = (e: React.DragEvent, folderId: number | null) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragMoveTargetId === folderId) {
      setDragMoveTargetId(undefined);
    }
  };

  const handleDragMoveTargetDrop = (e: React.DragEvent, folderId: number | null) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDraggingOver(false);
    setDragOverFolderId(null);
    setIsDraggingAttachment(false);
    setDragMoveTargetId(undefined);

    const rawData = e.dataTransfer.getData("application/json");
    if (!rawData) return;
    try {
      const parsed = JSON.parse(rawData) as { attachmentId?: unknown };
      if (typeof parsed.attachmentId === "number") {
        void handleMoveAttachment(parsed.attachmentId, folderId);
      }
    } catch {
      // ignore
    }
  };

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
        {isDraggingOver && dragOverFolderId == null && (
          <div className="pointer-events-none absolute inset-0 z-20 rounded-xl border-2 border-dashed border-[color:var(--dash-accent,#111111)] bg-[color:var(--dash-accent,#111111)]/[0.04]" />
        )}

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

          <RelatedSectionHeaderActions className="flex items-center gap-2">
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
          </RelatedSectionHeaderActions>
        </div>

        
        {activeFolderId == null && (
          <EntityAttachmentsLibraryRoot
            folders={folders}
            rootFiles={libraryReady ? libraryRootFiles : unfiledFiles}
            fileCountByFolderId={folderFilesMap}
            dragOverFolderId={dragOverFolderId}
            emptyTitle={t("attachmentsTab.emptyTitle")}
            emptyDescription={t("attachmentsTab.emptyDescription")}
            deletingAttachmentId={deletingAttachmentId}
            onOpenFolder={(id) => setActiveFolderId(id)}
            onRenameFolder={(folder) => openRenameFolderModal(folder)}
            onDeleteFolder={(folder) => void handleDeleteFolder(folder)}
            onDeleteFile={(att) => void handleDeleteAttachment(att.id)}
            onMoveFile={(att) => setPendingMoveAttachment(att)}
            onCopyFile={(att) => setPendingCopyAttachment(att)}
            onFolderDragEnter={handleFolderDragEnter}
            onFolderDragOver={handleFolderDragOver}
            onFolderDragLeave={handleFolderDragLeave}
            onFolderDrop={handleFolderDrop}
          />
        )}

        {activeFolderId != null && (
          <div className="space-y-4 p-4">
            <EntityAttachmentDragMovePanel
              open={isDraggingAttachment}
              folders={folders.map((folder) => ({ id: folder.id, name: folder.name }))}
              sourceFolderId={activeFolderId}
              dragOverTargetId={dragMoveTargetId}
              includeUnfiled
              onTargetDragEnter={handleDragMoveTargetEnter}
              onTargetDragOver={handleDragMoveTargetOver}
              onTargetDragLeave={handleDragMoveTargetLeave}
              onTargetDrop={handleDragMoveTargetDrop}
            />
            <EntityAttachmentsFilesTable
              files={displayedFiles}
              emptyTitle={t("folders.emptyFolder")}
              emptyActionLabel={uploading ? "Uploading…" : t("folders.uploadToFolder")}
              onEmptyAction={triggerFileInput}
              emptyActionDisabled={uploading}
              deletingAttachmentId={deletingAttachmentId}
              onDelete={(att) => void handleDeleteAttachment(att.id)}
              onMove={(att) => setPendingMoveAttachment(att)}
              onCopy={(att) => setPendingCopyAttachment(att)}
              onInternalDragStart={() => {
                setIsDraggingAttachment(true);
                setDragMoveTargetId(undefined);
              }}
              onInternalDragEnd={() => {
                setIsDraggingAttachment(false);
                setDragMoveTargetId(undefined);
                setDragOverFolderId(null);
              }}
            />
          </div>
        )}
      </section>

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

      {pendingMoveAttachment || pendingCopyAttachment ? (
        <SelectAttachmentDestinationModal
          open
          mode={pendingMoveAttachment ? "move" : "copy"}
          folders={folders.map((folder) => ({ id: folder.id, name: folder.name }))}
          sourceFolderId={resolveAttachmentFolderId(
            (pendingMoveAttachment ?? pendingCopyAttachment)?.folder,
          )}
          fileName={
            (pendingMoveAttachment ?? pendingCopyAttachment)?.file_name ||
            (typeof (pendingMoveAttachment ?? pendingCopyAttachment)?.file === "string"
              ? String((pendingMoveAttachment ?? pendingCopyAttachment)?.file).split("/").pop()
              : null)
          }
          busy={movingAttachmentId != null || copyingAttachment}
          onClose={() => {
            setPendingMoveAttachment(null);
            setPendingCopyAttachment(null);
          }}
          onSelect={async (folderId) => {
            if (pendingMoveAttachment?.id != null) {
              await handleMoveAttachment(pendingMoveAttachment.id, folderId);
              setPendingMoveAttachment(null);
              return;
            }
            if (pendingCopyAttachment) {
              await handleCopyAttachment(pendingCopyAttachment, folderId);
              setPendingCopyAttachment(null);
            }
          }}
        />
      ) : null}
    </div>
  );
}

