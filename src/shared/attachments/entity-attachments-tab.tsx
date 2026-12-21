"use client";

import * as React from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  hasEntityAttachment,
  resolveEntityAttachmentLabel,
  resolveEntityAttachmentUrl,
} from "@/shared/attachments/entity-attachment-display.util";
import type {
  EntityAttachment,
  EntityAttachmentWriteRef,
} from "@/shared/attachments/entity-attachment.types";
import { formatFileSize, getFileIcon } from "@/shared/attachments/entity-attachments-files-table";
import { formatAttachmentDate } from "@/shared/attachments/entity-attachments-library.util";
import { detailTabSectionClassName } from "@/shared/components/layout/detail-tab-layout";
import { DetailTabListShell } from "@/shared/components/layout/detail-tab-list-shell";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import {
  AppButton,
  DashboardEmptyState,
  DataTable,
  DataTableBody,
  DataTableHead,
  DataTableRow,
  DataTableScroll,
  DataTableTd,
  DataTableTh,
  type DashboardEmptyStateIconName,
} from "@/shared/ui";

type AttachmentRow = {
  key: string;
  id?: number;
  file_name: string;
  file_url?: string;
  file_size?: number | null;
  created_at?: string | null;
};

function nextAttachmentKey(): string {
  return `att-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function mapApiAttachments(rows: EntityAttachment[] | null | undefined): AttachmentRow[] {
  if (!rows?.length) return [];
  return rows.filter(hasEntityAttachment).map((row) => ({
    key: row.id != null ? `id-${row.id}` : nextAttachmentKey(),
    id: row.id,
    file_name: resolveEntityAttachmentLabel(row),
    file_url: resolveEntityAttachmentUrl(row) ?? undefined,
    file_size: row.file_size,
    created_at: row.created_at,
  }));
}

export type EntityAttachmentsTabProps = {
  entityId: number;
  attachments: EntityAttachment[] | null | undefined;
  emptyIconName: DashboardEmptyStateIconName;
  updateAttachments: (refs: EntityAttachmentWriteRef[]) => Promise<unknown>;
  onSaved: () => void | Promise<void>;
};

/** Attachments list + upload/remove — same UX as quotation attachments. */
export function EntityAttachmentsTab({
  entityId,
  attachments,
  emptyIconName,
  updateAttachments,
  onSaved,
}: EntityAttachmentsTabProps) {
  const t = useTranslations("Dashboard.common.attachmentsTab");
  const tLib = useTranslations("Dashboard.common.attachmentLibrary");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [rows, setRows] = React.useState<AttachmentRow[]>(() => mapApiAttachments(attachments));
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setRows(mapApiAttachments(attachments));
  }, [entityId, attachments]);

  async function uploadFiles(files: FileList | null) {
    if (!files?.length || busy) return;
    const list = Array.from(files);
    if (inputRef.current) inputRef.current.value = "";
    setBusy(true);
    try {
      await updateAttachments(list.map((file) => ({ file })));
      toastSuccess(t("uploadedToast"));
      await onSaved();
    } catch (error) {
      toastApiError(error, t("uploadError"));
    } finally {
      setBusy(false);
    }
  }

  async function removeAttachment(row: AttachmentRow) {
    if (busy || row.id == null) return;
    setBusy(true);
    try {
      await updateAttachments([{ id: row.id, is_deleted: true }]);
      toastSuccess(t("deletedToast"));
      await onSaved();
    } catch (error) {
      toastApiError(error, t("deleteError"));
    } finally {
      setBusy(false);
    }
  }

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      multiple
      className="sr-only"
      disabled={busy}
      onChange={(e) => void uploadFiles(e.target.files)}
    />
  );

  const addFilesButton = (
    <AppButton
      type="button"
      variant="secondary"
      size="sm"
      loading={busy}
      disabled={busy}
      onClick={() => inputRef.current?.click()}
    >
      <Upload className="size-3.5" aria-hidden />
      {t("addFiles")}
    </AppButton>
  );

  return (
    <div className={detailTabSectionClassName}>
      {fileInput}
      <DetailTabListShell
        loading={false}
        loadError={null}
        isEmpty={rows.length === 0}
        actions={addFilesButton}
        alwaysShowActions
        loadingFallback={null}
        emptyFallback={
          <DashboardEmptyState
            fill
            iconName={emptyIconName}
            title={t("emptyTitle")}
            description={t("emptyDescription")}
          />
        }
      >
        <DataTableScroll data-related-scroll="">
          <DataTable className="min-w-full">
            <DataTableHead>
              <tr>
                <DataTableTh>{tLib("colName")}</DataTableTh>
                <DataTableTh className="hidden w-24 sm:table-cell">{tLib("colSize")}</DataTableTh>
                <DataTableTh className="hidden w-36 md:table-cell">{tLib("colCreatedAt")}</DataTableTh>
                <DataTableTh className="w-20">
                  <span className="sr-only">{tLib("colActions")}</span>
                </DataTableTh>
              </tr>
            </DataTableHead>
            <DataTableBody>
              {rows.map((row) => {
                const href = row.file_url?.trim() || null;
                const label = row.file_name;
                return (
                  <DataTableRow key={row.key}>
                    <DataTableTd className="max-w-0">
                      <div className="flex min-w-0 items-center gap-2">
                        {getFileIcon(null, label)}
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-w-0 truncate font-medium text-slate-800 hover:underline dark:text-slate-100"
                            title={label}
                          >
                            {label}
                          </a>
                        ) : (
                          <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                            {label}
                          </span>
                        )}
                      </div>
                    </DataTableTd>
                    <DataTableTd className="hidden tabular-nums sm:table-cell">{formatFileSize(row.file_size)}</DataTableTd>
                    <DataTableTd className="hidden whitespace-nowrap text-slate-500 md:table-cell dark:text-slate-400">
                      {formatAttachmentDate(row.created_at)}
                    </DataTableTd>
                    <DataTableTd className="py-0">
                      <div className="flex items-center justify-end gap-0.5 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
                        {href ? (
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex size-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            aria-label={t("downloadAria", { name: label })}
                            title={t("download")}
                          >
                            <Download className="size-3.5" aria-hidden />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          disabled={busy || row.id == null}
                          onClick={() => void removeAttachment(row)}
                          className="inline-flex size-7 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          aria-label={t("removeAria", { name: label })}
                          title={t("remove")}
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </div>
                    </DataTableTd>
                  </DataTableRow>
                );
              })}
            </DataTableBody>
          </DataTable>
        </DataTableScroll>
      </DetailTabListShell>
    </div>
  );
}
