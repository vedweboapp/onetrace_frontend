"use client";

import * as React from "react";
import { Edit3, Folder, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";
import { EntityAttachmentsFilesTable } from "@/shared/attachments/entity-attachments-files-table";
import {
  formatAttachmentActor,
  formatAttachmentDate,
  type EntityFolderRef,
} from "@/shared/attachments/entity-attachments-library.util";
import { cn } from "@/core/utils/http.util";

type FolderRow = EntityFolderRef & { id: number; name: string };

type Props = {
  folders: FolderRow[];
  rootFiles: EntityAttachment[];
  /** Either a count map or a files-by-folder map (length is used). */
  fileCountByFolderId?: ReadonlyMap<number, number | readonly unknown[]>;
  dragOverFolderId?: number | null;
  emptyTitle: string;
  emptyDescription: string;
  deletingAttachmentId?: number | null;
  onOpenFolder: (folderId: number) => void;
  onRenameFolder: (folder: FolderRow) => void;
  onDeleteFolder: (folder: FolderRow) => void;
  onDeleteFile: (file: EntityAttachment) => void;
  onMoveFile: (file: EntityAttachment) => void;
  onCopyFile: (file: EntityAttachment) => void;
  onFolderDragEnter?: (e: React.DragEvent, folderId: number) => void;
  onFolderDragOver?: (e: React.DragEvent, folderId: number) => void;
  onFolderDragLeave?: (e: React.DragEvent, folderId: number) => void;
  onFolderDrop?: (e: React.DragEvent, folderId: number) => void;
};

export function EntityAttachmentsLibraryRoot({
  folders,
  rootFiles,
  fileCountByFolderId,
  dragOverFolderId = null,
  emptyTitle,
  emptyDescription,
  deletingAttachmentId = null,
  onOpenFolder,
  onRenameFolder,
  onDeleteFolder,
  onDeleteFile,
  onMoveFile,
  onCopyFile,
  onFolderDragEnter,
  onFolderDragOver,
  onFolderDragLeave,
  onFolderDrop,
}: Props) {
  const t = useTranslations("Dashboard.common.attachmentLibrary");

  const isEmpty = folders.length === 0 && rootFiles.length === 0;

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-[color:var(--dash-accent,#111111)]/10 text-[color:var(--dash-accent,#111111)] ring-1 ring-[color:var(--dash-accent,#111111)]/15">
          <Folder className="size-6" strokeWidth={1.75} />
        </span>
        <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">{emptyTitle}</h3>
        <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {folders.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {t("foldersHeading")}
            </h3>
            <span className="tabular-nums text-[11px] text-slate-400">{folders.length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-[13px]">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-[0.06em] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="px-4 py-2.5 font-semibold">{t("colName")}</th>
                  <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">{t("colFiles")}</th>
                  <th className="hidden px-4 py-2.5 font-semibold md:table-cell">{t("colCreatedAt")}</th>
                  <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">{t("colCreatedBy")}</th>
                  <th className="w-20 px-2 py-2">
                    <span className="sr-only">{t("colActions")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {folders.map((folder) => {
                  const mapped = fileCountByFolderId?.get(folder.id);
                  const mappedCount =
                    typeof mapped === "number"
                      ? mapped
                      : Array.isArray(mapped)
                        ? mapped.length
                        : undefined;
                  const count =
                    folder.file_count ??
                    folder.attachments?.length ??
                    mappedCount ??
                    0;
                  return (
                    <tr
                      key={folder.id}
                      className={cn(
                        "group border-b border-slate-100 last:border-b-0 dark:border-slate-800/80",
                        "hover:bg-slate-50/80 dark:hover:bg-slate-900/50",
                        dragOverFolderId === folder.id &&
                          "bg-[color:color-mix(in_srgb,var(--dash-accent,#0284c7)_10%,white)] dark:bg-[color:color-mix(in_srgb,var(--dash-accent,#0284c7)_18%,#0f172a)]",
                      )}
                      onDragEnter={onFolderDragEnter ? (e) => onFolderDragEnter(e, folder.id) : undefined}
                      onDragOver={onFolderDragOver ? (e) => onFolderDragOver(e, folder.id) : undefined}
                      onDragLeave={onFolderDragLeave ? (e) => onFolderDragLeave(e, folder.id) : undefined}
                      onDrop={onFolderDrop ? (e) => onFolderDrop(e, folder.id) : undefined}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => onOpenFolder(folder.id)}
                          className="inline-flex min-w-0 max-w-full items-center gap-2 text-left"
                        >
                          <Folder
                            className="size-5 shrink-0 fill-sky-500 text-sky-600 dark:fill-sky-400 dark:text-sky-300"
                            strokeWidth={1.5}
                            aria-hidden
                          />
                          <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                            {folder.name}
                          </span>
                        </button>
                        <span className="mt-0.5 block pl-7 text-[11px] text-slate-400 sm:hidden">
                          {t("filesCount", { count })}
                        </span>
                      </td>
                      <td className="hidden px-4 py-3 tabular-nums text-slate-600 sm:table-cell dark:text-slate-300">
                        {t("filesCount", { count })}
                      </td>
                      <td className="hidden px-4 py-3 text-slate-500 md:table-cell dark:text-slate-400">
                        {formatAttachmentDate(folder.created_at)}
                      </td>
                      <td className="hidden px-4 py-3 text-slate-500 lg:table-cell dark:text-slate-400">
                        <span
                          className="block max-w-[12rem] truncate"
                          title={formatAttachmentActor(folder.created_by)}
                        >
                          {formatAttachmentActor(folder.created_by)}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => onRenameFolder(folder)}
                            title={t("rename")}
                            className="inline-flex size-7 items-center justify-center rounded-md text-sky-600 transition hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/40"
                          >
                            <Edit3 className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteFolder(folder)}
                            title={t("delete")}
                            className="inline-flex size-7 items-center justify-center rounded-md text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {rootFiles.length > 0 ? (
        <EntityAttachmentsFilesTable
          files={rootFiles}
          heading={t("rootFilesHeading")}
          deletingAttachmentId={deletingAttachmentId}
          onDelete={onDeleteFile}
          onMove={onMoveFile}
          onCopy={onCopyFile}
        />
      ) : null}
    </div>
  );
}
