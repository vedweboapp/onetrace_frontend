"use client";

import * as React from "react";
import { File, FileImage, FileSpreadsheet, FileText, Folder, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";
import { EntityAttachmentFileActions } from "@/shared/attachments/entity-attachment-file-actions";
import {
  downloadEntityAttachment,
  getEntityAttachmentName,
  getEntityAttachmentUrl,
} from "@/shared/attachments/download-entity-attachment.util";
import {
  formatAttachmentActor,
  formatAttachmentDate,
} from "@/shared/attachments/entity-attachments-library.util";
import { cn } from "@/core/utils/http.util";

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileIcon(contentType?: string | null, fileName?: string | null) {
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
    name.endsWith(".svg") ||
    name.endsWith(".webp")
  ) {
    return <FileImage className="size-4 shrink-0 text-sky-500" aria-hidden />;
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

type Props = {
  files: EntityAttachment[];
  heading?: string | null;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  emptyActionDisabled?: boolean;
  deletingAttachmentId?: number | null;
  onDelete: (file: EntityAttachment) => void;
  onMove: (file: EntityAttachment) => void;
  onCopy: (file: EntityAttachment) => void;
  /** Fired when an internal file row drag starts / ends (for in-folder move targets). */
  onInternalDragStart?: (file: EntityAttachment) => void;
  onInternalDragEnd?: () => void;
  className?: string;
};

export function EntityAttachmentsFilesTable({
  files,
  heading,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  emptyActionDisabled,
  deletingAttachmentId = null,
  onDelete,
  onMove,
  onCopy,
  onInternalDragStart,
  onInternalDragEnd,
  className,
}: Props) {
  const t = useTranslations("Dashboard.common.attachmentLibrary");
  const [downloadingId, setDownloadingId] = React.useState<number | null>(null);

  async function handleDownload(file: EntityAttachment) {
    const id = typeof file.id === "number" ? file.id : null;
    if (id != null) setDownloadingId(id);
    try {
      await downloadEntityAttachment(file);
    } finally {
      setDownloadingId(null);
    }
  }

  if (files.length === 0) {
    return (
      <div
        data-empty-state=""
        className={cn(
          "flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-14 text-center dark:border-slate-800",
          className,
        )}
      >
        <span
          data-empty-icon=""
          className="flex size-12 items-center justify-center rounded-xl bg-[color:var(--dash-accent,#111111)]/10 text-[color:var(--dash-accent,#111111)] ring-1 ring-[color:var(--dash-accent,#111111)]/15"
        >
          <Folder className="size-6" strokeWidth={1.75} />
        </span>
        {emptyTitle ? (
          <p data-empty-title="" className="mt-3 text-sm font-medium text-slate-600 dark:text-slate-400">
            {emptyTitle}
          </p>
        ) : null}
        {emptyDescription ? (
          <p data-empty-desc="" className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
            {emptyDescription}
          </p>
        ) : null}
        {onEmptyAction && emptyActionLabel ? (
          <button
            data-empty-inline-action=""
            type="button"
            disabled={emptyActionDisabled}
            onClick={onEmptyAction}
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-[color:var(--dash-accent,#111111)] underline underline-offset-4 hover:opacity-80 disabled:opacity-50"
          >
            <Upload className="size-4" />
            {emptyActionLabel}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <section
      data-attachments-table=""
      className={cn(
        "overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-800",
        className,
      )}
    >
      <div
        data-attachments-heading=""
        className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40"
      >
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {heading ?? t("rootFilesHeading")}
        </h3>
        <span className="tabular-nums text-[11px] text-slate-400">{files.length}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-[13px]">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-[0.06em] text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr className="border-b border-slate-100 dark:border-slate-800">
              <th className="px-4 py-2.5 font-semibold">{t("colName")}</th>
              <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">{t("colSize")}</th>
              <th className="hidden px-4 py-2.5 font-semibold md:table-cell">{t("colCreatedAt")}</th>
              <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">{t("colCreatedBy")}</th>
              <th className="w-36 px-2 py-2">
                <span className="sr-only">{t("colActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {files.map((file, idx) => {
              const url = getEntityAttachmentUrl(file) || "#";
              const name = getEntityAttachmentName(file);
              const canDrag = typeof file.id === "number";
              return (
                <tr
                  key={file.id ?? `file-${idx}`}
                  draggable={canDrag}
                  onDragStart={(e) => {
                    if (!canDrag) return;
                    e.dataTransfer.setData(
                      "application/json",
                      JSON.stringify({ attachmentId: file.id }),
                    );
                    e.dataTransfer.effectAllowed = "move";
                    onInternalDragStart?.(file);
                  }}
                  onDragEnd={() => {
                    onInternalDragEnd?.();
                  }}
                  className={cn(
                    "group border-b border-slate-100 last:border-b-0 hover:bg-slate-50/80 dark:border-slate-800/80 dark:hover:bg-slate-900/50",
                    canDrag && "cursor-grab active:cursor-grabbing",
                  )}
                >
                  <td className="px-4 py-3">
                    <div className="inline-flex min-w-0 max-w-full items-center gap-2">
                      <span className="shrink-0">{getFileIcon(file.content_type_value, name)}</span>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        draggable={false}
                        className="min-w-0 truncate font-medium text-slate-800 hover:underline dark:text-slate-100"
                        title={name}
                      >
                        {name}
                      </a>
                    </div>
                    <p className="mt-0.5 pl-6 text-[11px] text-slate-400 sm:hidden">
                      {formatFileSize(file.file_size)} · {formatAttachmentDate(file.created_at)}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 tabular-nums text-slate-600 sm:table-cell dark:text-slate-300">
                    {formatFileSize(file.file_size)}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-500 md:table-cell dark:text-slate-400">
                    {formatAttachmentDate(file.created_at)}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-500 lg:table-cell dark:text-slate-400">
                    <span
                      className="block max-w-[12rem] truncate"
                      title={formatAttachmentActor(file.created_by)}
                    >
                      {formatAttachmentActor(file.created_by)}
                    </span>
                  </td>
                  <td className="px-2 py-2.5" onMouseDown={(e) => e.stopPropagation()}>
                    <EntityAttachmentFileActions
                      deleting={deletingAttachmentId === file.id}
                      downloading={downloadingId === file.id}
                      onDownload={() => void handleDownload(file)}
                      onMove={() => onMove(file)}
                      onCopy={() => onCopy(file)}
                      onDelete={() => onDelete(file)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
