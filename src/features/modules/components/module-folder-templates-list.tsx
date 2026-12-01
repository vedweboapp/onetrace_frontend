"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  File,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import api from "@/core/api/axios";
import { triggerBlobDownload } from "@/shared/mass-actions/mass-action.util";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { useRouter, usePathname } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { routes } from "@/shared/config/routes";
import { AppButton, AppModal, SurfaceShell, surfaceInputClassName } from "@/shared/ui";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import {
  deleteModuleFolderDefaultFile,
  fetchModuleFolderTemplateDetail,
  fetchModuleFolderTemplates,
  fetchModuleNames,
  uploadModuleFolderDefaultFile,
  createModuleFolderTemplate,
  updateModuleFolderTemplate,
  deleteModuleFolderTemplate,
  type ModuleFolderDefaultFileItem,
  type ModuleFolderTemplateItem,
  type ModuleNameItem,
} from "@/features/modules/api/modules.api";
import { ModuleFolderTemplatePickerModal } from "./module-folder-template-picker-modal";

function getFolderLabel(item: ModuleFolderTemplateItem): string {
  return item.name || item.folder_name || `Folder #${item.id}`;
}

function getFileLabel(item: ModuleFolderDefaultFileItem): string {
  return item.name || item.file_name || `File #${item.id}`;
}

function getFileUrl(item: ModuleFolderDefaultFileItem): string {
  return (item.file as string | undefined) || item.file_url || item.url || "#";
}

function getFileIcon(contentType?: string, fileName?: string) {
  const lower = (fileName || "").toLowerCase();
  const ct = (contentType || "").toLowerCase();
  if (ct.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg)$/.test(lower)) {
    return <FileImage className="size-4 shrink-0 text-blue-500" />;
  }
  if (ct.includes("spreadsheet") || /\.(xlsx?|csv)$/.test(lower)) {
    return <FileSpreadsheet className="size-4 shrink-0 text-emerald-500" />;
  }
  if (ct.includes("pdf") || lower.endsWith(".pdf")) {
    return <FileText className="size-4 shrink-0 text-rose-500" />;
  }
  return <File className="size-4 shrink-0 text-slate-400" />;
}

const HIDDEN_MODULE_VALUES = new Set(["jobschedule", "workertimeoff", "moduletemplate"]);

export function ModuleFolderTemplatesList() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const moduleParam = searchParams.get("module");
  const folderParam = searchParams.get("folder");

  const [modules, setModules] = React.useState<ModuleNameItem[]>([]);
  const [selectedModule, setSelectedModule] = React.useState<ModuleNameItem | null>(null);
  const [folderTemplates, setFolderTemplates] = React.useState<ModuleFolderTemplateItem[]>([]);
  const [selectedTemplate, setSelectedTemplate] = React.useState<ModuleFolderTemplateItem | null>(null);
  const [files, setFiles] = React.useState<ModuleFolderDefaultFileItem[]>([]);

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [modalOpen, setModalOpen] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [pendingMoveFile, setPendingMoveFile] = React.useState<{
    file: ModuleFolderDefaultFileItem;
    sourceTemplateId: number;
  } | null>(null);
  const [pendingCopyFile, setPendingCopyFile] =
    React.useState<ModuleFolderDefaultFileItem | null>(null);
  const [pasting, setPasting] = React.useState(false);
  const [deletingFileId, setDeletingFileId] = React.useState<number | null>(null);

  // Create folder template state (Level 2)
  const [createFolderModalOpen, setCreateFolderModalOpen] = React.useState(false);
  const [newFolderName, setNewFolderName] = React.useState("");
  const [creatingFolder, setCreatingFolder] = React.useState(false);

  // Rename / delete folder template state (Level 2)
  const [renameFolderTarget, setRenameFolderTarget] =
    React.useState<ModuleFolderTemplateItem | null>(null);
  const [renameFolderName, setRenameFolderName] = React.useState("");
  const [renamingFolder, setRenamingFolder] = React.useState(false);
  const [deletingFolderId, setDeletingFolderId] = React.useState<number | null>(null);

  const FOLDERS_PAGE_SIZE = 12;
  const FILES_PAGE_SIZE = 10;
  const [folderPage, setFolderPage] = React.useState(1);
  const [filesPage, setFilesPage] = React.useState(1);

  React.useEffect(() => {
    setFolderPage(1);
  }, [selectedModule]);

  React.useEffect(() => {
    setFilesPage(1);
  }, [selectedTemplate]);

  // Level 1: Load modules
  React.useEffect(() => {
    setLoading(true);
    setError(null);
    fetchModuleNames()
      .then((data) => {
        const filtered = data.filter((m) => !HIDDEN_MODULE_VALUES.has(m.value));
        setModules(filtered);
        // Restore from URL params
        if (moduleParam) {
          const mod = filtered.find((m) => m.value === moduleParam);
          if (mod) setSelectedModule(mod);
        }
      })
      .catch(() => setError("Failed to load modules."))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Level 2: Load folder templates when module is selected (and re-fetch when returning from a folder)
  React.useEffect(() => {
    if (!selectedModule || selectedTemplate) {
      if (!selectedModule) {
        setFolderTemplates([]);
        setSelectedTemplate(null);
      }
      return;
    }
    setLoading(true);
    setError(null);
    fetchModuleFolderTemplates(selectedModule.value)
      .then((data) => {
        setFolderTemplates(data);
        // Restore folder from URL param
        if (folderParam) {
          const folderId = Number(folderParam);
          const tpl = data.find((t) => t.id === folderId);
          if (tpl) setSelectedTemplate(tpl);
        }
      })
      .catch(() => setError("Failed to load folder templates."))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedModule, selectedTemplate]);

  // Level 3: Load folder template detail (GET module-folder-templates/{id}/)
  React.useEffect(() => {
    if (!selectedTemplate) {
      setFiles([]);
      return;
    }
    setLoading(true);
    setError(null);
    fetchModuleFolderTemplateDetail(selectedTemplate.id)
      .then((detail) => {
        if (detail && Array.isArray(detail.default_files)) {
          setFiles(detail.default_files);
        } else {
          setFiles([]);
        }
      })
      .catch(() => setError("Failed to load default files."))
      .finally(() => setLoading(false));
  }, [selectedTemplate]);

  // Sync state when URL searchParams change (e.g. clicking DetailPageHeader back arrow)
  React.useEffect(() => {
    if (!moduleParam) {
      setSelectedModule(null);
      setSelectedTemplate(null);
      return;
    }
    const mod = modules.find((m) => m.value === moduleParam);
    if (mod && mod.value !== selectedModule?.value) {
      setSelectedModule(mod);
    }
    if (!folderParam) {
      setSelectedTemplate(null);
    }
  }, [moduleParam, folderParam, modules, selectedModule?.value]);

  function pushParams(module?: string, folder?: number) {
    const params = new URLSearchParams();
    if (module) params.set("module", module);
    if (folder != null) params.set("folder", String(folder));
    router.push(`${pathname}?${params.toString()}`);
  }

  function handleSelectModule(mod: ModuleNameItem) {
    setSelectedModule(mod);
    setSelectedTemplate(null);
    pushParams(mod.value);
  }

  function handleSelectTemplate(tpl: ModuleFolderTemplateItem) {
    setSelectedTemplate(tpl);
    if (selectedModule) pushParams(selectedModule.value, tpl.id);
  }

  function handleBack() {
    if (selectedTemplate) {
      setSelectedTemplate(null);
      if (selectedModule) pushParams(selectedModule.value);
      return;
    }
    if (selectedModule) {
      setSelectedModule(null);
      router.push(pathname);
      return;
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedTemplate) return;
    setUploading(true);
    try {
      await uploadModuleFolderDefaultFile(selectedTemplate.id, file);
      await refreshFiles(selectedTemplate.id);
      toastSuccess("File uploaded");
    } catch (err) {
      toastApiError(err, "Failed to upload file");
    } finally {
      setUploading(false);
      // reset input so same file can be re-uploaded
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function refreshFiles(templateId: number) {
    try {
      const detail = await fetchModuleFolderTemplateDetail(templateId);
      if (detail && Array.isArray(detail.default_files)) {
        setFiles(detail.default_files);
      }
    } catch {
      // silent — keep existing files in state
    }
  }

  async function handleDeleteFile(fileId?: number) {
    if (!selectedTemplate || fileId == null || deletingFileId != null) return;
    setDeletingFileId(fileId);
    try {
      await deleteModuleFolderDefaultFile(selectedTemplate.id, fileId);
      await refreshFiles(selectedTemplate.id);
      toastSuccess("File deleted");
    } catch (err) {
      toastApiError(err, "Failed to delete file");
    } finally {
      setDeletingFileId(null);
    }
  }

  async function handlePasteMove() {
    if (!pendingMoveFile || !selectedTemplate || pasting) return;
    const url = getFileUrl(pendingMoveFile.file);
    const name = getFileLabel(pendingMoveFile.file);
    if (!url || url === "#") return;
    setPasting(true);
    try {
      const res = await api.get<Blob>(url, { responseType: "blob" });
      const blob = res.data;
      const fileInit: FilePropertyBag = { type: blob.type || "application/octet-stream" };
      const fileObj = new globalThis.File([blob], name, fileInit);
      await uploadModuleFolderDefaultFile(selectedTemplate.id, fileObj);
      if (pendingMoveFile.file.id != null) {
        await deleteModuleFolderDefaultFile(
          pendingMoveFile.sourceTemplateId,
          pendingMoveFile.file.id,
        ).catch(() => {});
      }
      await refreshFiles(selectedTemplate.id);
      setPendingMoveFile(null);
      toastSuccess("File moved successfully");
    } catch (err) {
      toastApiError(err, "Failed to move file");
    } finally {
      setPasting(false);
    }
  }

  async function handlePasteCopy() {
    if (!pendingCopyFile || !selectedTemplate || pasting) return;
    const url = getFileUrl(pendingCopyFile);
    const name = getFileLabel(pendingCopyFile);
    if (!url || url === "#") return;
    setPasting(true);
    try {
      const res = await api.get<Blob>(url, { responseType: "blob" });
      const blob = res.data;
      const fileInit: FilePropertyBag = { type: blob.type || "application/octet-stream" };
      const fileObj = new globalThis.File([blob], name, fileInit);
      await uploadModuleFolderDefaultFile(selectedTemplate.id, fileObj);
      await refreshFiles(selectedTemplate.id);
      setPendingCopyFile(null);
      toastSuccess("File copied successfully");
    } catch (err) {
      toastApiError(err, "Failed to copy file");
    } finally {
      setPasting(false);
    }
  }

  async function handleCreateFolder() {
    if (!selectedModule || !newFolderName.trim() || creatingFolder) return;
    const nextSortOrder =
      folderTemplates.length > 0
        ? Math.max(...folderTemplates.map((t) => (t.sort_order as number | undefined) ?? 0)) + 1
        : 1;
    setCreatingFolder(true);
    try {
      const created = await createModuleFolderTemplate({
        module: selectedModule.value,
        name: newFolderName.trim(),
        sort_order: nextSortOrder,
        is_active: true,
      });
      setFolderTemplates((prev) => [...prev, created]);
      setCreateFolderModalOpen(false);
      setNewFolderName("");
      toastSuccess("Folder created");
    } catch (err) {
      toastApiError(err, "Failed to create folder");
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleRenameFolder() {
    if (!renameFolderTarget || !renameFolderName.trim() || renamingFolder) return;
    setRenamingFolder(true);
    try {
      const updated = await updateModuleFolderTemplate(renameFolderTarget.id, {
        name: renameFolderName.trim(),
      });
      setFolderTemplates((prev) =>
        prev.map((t) => (t.id === updated.id ? { ...t, ...updated } : t)),
      );
      setRenameFolderTarget(null);
      setRenameFolderName("");
      toastSuccess("Folder renamed");
    } catch (err) {
      toastApiError(err, "Failed to rename folder");
    } finally {
      setRenamingFolder(false);
    }
  }

  async function handleDeleteFolder(tpl: ModuleFolderTemplateItem) {
    if (deletingFolderId != null) return;
    setDeletingFolderId(tpl.id);
    try {
      await deleteModuleFolderTemplate(tpl.id);
      setFolderTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
      toastSuccess("Folder deleted");
    } catch (err) {
      toastApiError(err, "Failed to delete folder");
    } finally {
      setDeletingFolderId(null);
    }
  }

  const headerTitle = selectedTemplate
    ? getFolderLabel(selectedTemplate)
    : selectedModule
      ? selectedModule.label
      : "Dynamic Folder Templates";

  const headerSubtitle = selectedTemplate
    ? `Default files in ${getFolderLabel(selectedTemplate)}`
    : selectedModule
      ? `Folder templates for ${selectedModule.label}`
      : "Select a module to view its folder templates.";

  const backHref = selectedTemplate && selectedModule
    ? `${pathname}?module=${encodeURIComponent(selectedModule.value)}`
    : selectedModule
      ? pathname
      : routes.dashboard.settingsCustomization;

  return (
    <div className="space-y-4">
      <DetailPageHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        backHref={backHref}
        backAriaLabel={
          selectedTemplate
            ? `Back to ${selectedModule?.label ?? "folders"}`
            : selectedModule
              ? "Back to modules"
              : "Back to customization"
        }
        actions={
          <div className="flex items-center gap-2">
            {selectedTemplate ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={(e) => void handleUpload(e)}
                />
                <AppButton
                  type="button"
                  size="sm"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="gap-1.5"
                >
                  {uploading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Upload className="size-4" />
                  )}
                  <span>{uploading ? "Uploading…" : "Upload File"}</span>
                </AppButton>
              </>
            ) : selectedModule ? (
              <AppButton
                type="button"
                size="sm"
                onClick={() => setCreateFolderModalOpen(true)}
                className="gap-1.5"
              >
                <Plus className="size-4" />
                <span>Create Folder</span>
              </AppButton>
            ) : null}
          </div>
        }
      />

      <SurfaceShell className="rounded-sm p-4 sm:p-6 overflow-visible">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="size-6 animate-spin text-slate-400" />
          </div>
        ) : error ? (
          <p className="py-8 text-center text-sm text-rose-500">{error}</p>
        ) : selectedTemplate ? (
          // Level 3: Default files list
          files.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No default files yet. Click <strong>Upload File</strong> to add one.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {files
                  .slice((filesPage - 1) * FILES_PAGE_SIZE, filesPage * FILES_PAGE_SIZE)
                  .map((file, idx) => (
                    <DefaultFileRow
                      key={file.id ?? `default-file-${idx}`}
                      file={file}
                      deleting={deletingFileId === file.id}
                      onDelete={() => void handleDeleteFile(file.id)}
                      isPendingMove={pendingMoveFile?.file.id === file.id}
                      onMoveTo={() => {
                        setPendingCopyFile(null);
                        setPendingMoveFile({
                          file,
                          sourceTemplateId: selectedTemplate.id,
                        });
                      }}
                      onCopyTo={() => {
                        setPendingMoveFile(null);
                        setPendingCopyFile(file);
                      }}
                    />
                  ))}
              </div>
              <ListPagination
                page={filesPage}
                totalPages={Math.max(1, Math.ceil(files.length / FILES_PAGE_SIZE))}
                onPageChange={setFilesPage}
              />
            </>
          )
        ) : selectedModule ? (
          // Level 2: Folder templates grid
          folderTemplates.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No folder templates found for {selectedModule.label}.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 p-2">
                {folderTemplates
                  .slice(
                    (folderPage - 1) * FOLDERS_PAGE_SIZE,
                    folderPage * FOLDERS_PAGE_SIZE,
                  )
                  .map((tpl) => {
                    const label = getFolderLabel(tpl);
                    const isDeleting = deletingFolderId === tpl.id;
                    return (
                      <div key={tpl.id} className="group relative flex flex-col items-center rounded-xl bg-transparent p-3 text-center transition duration-150 hover:bg-slate-100/60 dark:hover:bg-slate-800/40">
                        {/* Ellipsis menu — top-right corner */}
                        <FolderCardMenu
                          onRename={() => {
                            setRenameFolderTarget(tpl);
                            setRenameFolderName(getFolderLabel(tpl));
                          }}
                          onDelete={() => void handleDeleteFolder(tpl)}
                          deleting={isDeleting}
                        />
                        {/* Clickable folder area */}
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => handleSelectTemplate(tpl)}
                          className="flex flex-col items-center w-full cursor-pointer disabled:opacity-50"
                        >
                          <div className="flex w-full items-center justify-center pt-2 pb-1">
                            {isDeleting ? (
                              <Loader2 className="size-16 sm:size-20 animate-spin text-slate-300" />
                            ) : (
                              <Folder
                                className="size-16 sm:size-20 fill-[color:var(--dash-accent,#111111)] text-[color:var(--dash-accent,#111111)] drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
                                strokeWidth={1}
                              />
                            )}
                          </div>
                          <div className="mt-2 w-full min-w-0">
                            <p
                              className="truncate text-sm font-semibold text-slate-800 transition-colors group-hover:text-[color:var(--dash-accent,#111111)] dark:text-slate-100"
                              title={label}
                            >
                              {label}
                            </p>
                          </div>
                        </button>
                      </div>
                    );
                  })}
              </div>
              <ListPagination
                page={folderPage}
                totalPages={Math.max(
                  1,
                  Math.ceil(folderTemplates.length / FOLDERS_PAGE_SIZE),
                )}
                onPageChange={setFolderPage}
              />
            </>
          )
        ) : (
          // Level 1: Module grid
          modules.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">No modules found.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 p-2">
              {modules.map((mod) => (
                <button
                  key={mod.value}
                  type="button"
                  onClick={() => handleSelectModule(mod)}
                  className="group relative flex flex-col items-center justify-between rounded-xl bg-transparent p-3 text-center transition duration-150 hover:bg-slate-100/60 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <div className="flex w-full items-center justify-center pt-2 pb-1">
                    <Folder
                      className="size-16 sm:size-20 fill-[color:var(--dash-accent,#111111)] text-[color:var(--dash-accent,#111111)] drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
                      strokeWidth={1}
                    />
                  </div>
                  <div className="mt-2 w-full min-w-0">
                    <p
                      className="truncate text-sm font-semibold text-slate-800 transition-colors group-hover:text-[color:var(--dash-accent,#111111)] dark:text-slate-100"
                      title={mod.label}
                    >
                      {mod.label}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )
        )}
      </SurfaceShell>

      <ModuleFolderTemplatePickerModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
      />

      {/* Create Folder Template Modal (Level 2) */}
      <AppModal
        open={createFolderModalOpen}
        onClose={() => {
          setCreateFolderModalOpen(false);
          setNewFolderName("");
        }}
        title="Create Folder Template"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <AppButton
              variant="secondary"
              size="sm"
              onClick={() => {
                setCreateFolderModalOpen(false);
                setNewFolderName("");
              }}
            >
              Cancel
            </AppButton>
            <AppButton
              size="sm"
              disabled={!newFolderName.trim() || creatingFolder}
              onClick={() => void handleCreateFolder()}
            >
              {creatingFolder ? "Creating…" : "Create"}
            </AppButton>
          </div>
        }
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Folder Name
          </label>
          <input
            type="text"
            autoFocus
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleCreateFolder();
            }}
            placeholder="e.g. Standards"
            className={surfaceInputClassName}
          />
        </div>
      </AppModal>

      {/* Rename Folder Template Modal */}
      <AppModal
        open={!!renameFolderTarget}
        onClose={() => {
          setRenameFolderTarget(null);
          setRenameFolderName("");
        }}
        title="Rename Folder"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <AppButton
              variant="secondary"
              size="sm"
              onClick={() => {
                setRenameFolderTarget(null);
                setRenameFolderName("");
              }}
            >
              Cancel
            </AppButton>
            <AppButton
              size="sm"
              disabled={!renameFolderName.trim() || renamingFolder}
              onClick={() => void handleRenameFolder()}
            >
              {renamingFolder ? "Saving…" : "Save"}
            </AppButton>
          </div>
        }
      >
        <div>
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Folder Name
          </label>
          <input
            type="text"
            autoFocus
            value={renameFolderName}
            onChange={(e) => setRenameFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleRenameFolder();
            }}
            className={surfaceInputClassName}
          />
        </div>
      </AppModal>

      {pendingMoveFile && selectedTemplate ? (
        <div className="fixed bottom-6 right-6 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPendingMoveFile(null)}
            title="Cancel move"
            aria-label="Cancel move"
            className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
          <AppButton
            type="button"
            disabled={pasting}
            onClick={() => void handlePasteMove()}
            title="Paste here (Move)"
            aria-label="Paste here"
            className="size-11 rounded-full p-0 shadow-lg"
          >
            {pasting ? (
              <Loader2 className="size-5 animate-spin" />
            ) : (
              <ClipboardPaste className="size-5" />
            )}
          </AppButton>
        </div>
      ) : null}

      {pendingCopyFile && selectedTemplate ? (
        <div className="fixed bottom-6 right-6 z-40 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPendingCopyFile(null)}
            title="Cancel copy"
            aria-label="Cancel copy"
            className="inline-flex size-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-lg transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="size-4" />
          </button>
          <AppButton
            type="button"
            disabled={pasting}
            onClick={() => void handlePasteCopy()}
            title="Paste here (Copy)"
            aria-label="Paste copy here"
            className="size-11 rounded-full p-0 shadow-lg"
          >
            {pasting ? (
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

function DefaultFileRow({
  file,
  deleting,
  onDelete,
  isPendingMove,
  onMoveTo,
  onCopyTo,
}: {
  file: ModuleFolderDefaultFileItem;
  deleting?: boolean;
  onDelete: () => void;
  isPendingMove?: boolean;
  onMoveTo: () => void;
  onCopyTo: () => void;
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

  const name = getFileLabel(file);
  const url = getFileUrl(file);

  async function handleDownload() {
    if (downloading || !url || url === "#") return;
    setDownloading(true);
    try {
      const res = await api.get<Blob>(url, { responseType: "blob" });
      triggerBlobDownload(res.data, name);
    } catch {
      window.open(url, "_blank");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div
      className={`group flex items-center justify-between gap-3 px-2 py-2.5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
        isPendingMove ? "bg-blue-50/50 dark:bg-blue-950/20" : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {getFileIcon(file.content_type_value, name)}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="truncate text-xs sm:text-sm font-medium text-slate-800 hover:text-[color:var(--dash-accent,#0284c7)] hover:underline dark:text-slate-100"
        >
          {name}
        </a>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {file.id != null ? (
          <button
            type="button"
            disabled={deleting}
            onClick={onDelete}
            title="Delete file"
            className="inline-flex size-7 items-center justify-center rounded text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
          >
            {deleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
          </button>
        ) : null}
        {url !== "#" ? (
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
                <span>Download</span>
              </button>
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
            </div>
          ) : null}
        </div>
        ) : null}
      </div>
    </div>
  );
}

function FolderCardMenu({
  onRename,
  onDelete,
  deleting,
}: {
  onRename: () => void;
  onDelete: () => void;
  deleting?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="absolute top-1.5 right-1.5 z-10">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title="Folder actions"
        className="inline-flex size-6 items-center justify-center rounded opacity-0 group-hover:opacity-100 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
      >
        <MoreVertical className="size-3.5" />
      </button>
      {open ? (
        <div className="absolute right-0 top-7 z-20 min-w-[130px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onRename();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Pencil className="size-3.5 text-slate-500 dark:text-slate-400" />
            <span>Rename</span>
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
              onDelete();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            {deleting ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Trash2 className="size-3.5" />
            )}
            <span>Delete</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ListPagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <div className="mt-4 flex items-center justify-end gap-2 bg-transparent">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous page"
        className="inline-flex size-7 items-center justify-center rounded text-slate-600 transition hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <ChevronLeft className="size-4" />
      </button>
      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
        {page} / {totalPages}
      </span>
      <button
        type="button"
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
        aria-label="Next page"
        className="inline-flex size-7 items-center justify-center rounded text-slate-600 transition hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        <ChevronRight className="size-4" />
      </button>
    </div>
  );
}
