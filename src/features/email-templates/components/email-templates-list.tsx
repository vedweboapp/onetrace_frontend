"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { getApiErrorDisplayMessage, toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useListUrlState } from "@/shared/hooks/use-list-url-state";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import {
  AppButton, CheckmarkSelect, ConfirmDialog, DashboardLoadErrorState, DataTable, DataTableBody, DataTableEmptyRow,
  DataTableHead, DataTablePaginationBar, DataTableRow, DataTableTd, DataTableTh, ListPageSearchField,
} from "@/shared/ui";
import {
  deleteEmailTemplate, fetchEmailTemplateFolders, fetchEmailTemplatesPage, massDeleteEmailTemplates,
} from "@/features/email-templates/api/email-template.api";
import { useEmailModules } from "@/features/email-templates/hooks/use-email-modules";
import type {
  EmailTemplate, EmailTemplateFolder, EmailTemplatePagination,
} from "@/features/email-templates/types/email-template.types";
import { emailModuleLabel, emailUserName } from "@/features/email-templates/utils/email-html.util";

const EMPTY_PAGINATION: EmailTemplatePagination = {
  total_records: 0,
  total_pages: 1,
  current_page: 1,
  page_size: 20,
  next: null,
  previous: null,
};

export function EmailTemplatesList() {
  const t = useTranslations("Dashboard.emailTemplates");
  const tList = useTranslations("Dashboard.list");
  const dateFmt = useDashboardDateFormat();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { modules } = useEmailModules();
  const { page, pageSize, search, setUrl, setPage, setPageSize } = useListUrlState();
  const moduleFilter = searchParams.get("module_name") ?? "";
  const folderFilter = searchParams.get("folder") ?? "";

  const [rows, setRows] = React.useState<EmailTemplate[]>([]);
  const [pagination, setPagination] = React.useState<EmailTemplatePagination>(EMPTY_PAGINATION);
  const [folders, setFolders] = React.useState<EmailTemplateFolder[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);
  const pageRange = getListPageRange(pagination);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const result = await fetchEmailTemplatesPage(page, pageSize, {
          search: search || undefined,
          module_name: moduleFilter || undefined,
          folder: folderFilter || undefined,
        });
        if (cancelled) return;
        if (result.items.length === 0 && page > 1 && result.pagination.total_pages < page) {
          setPage(Math.max(1, result.pagination.total_pages));
          return;
        }
        setRows(result.items);
        setPagination(result.pagination);
        setSelected(new Set());
      } catch (error) {
        if (!cancelled) {
          setRows([]);
          setPagination(EMPTY_PAGINATION);
          setLoadError(getApiErrorDisplayMessage(error, t("loadError")));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, pageSize, search, moduleFilter, folderFilter, refreshNonce, setPage, t]);

  React.useEffect(() => {
    let cancelled = false;
    fetchEmailTemplateFolders()
      .then((items) => !cancelled && setFolders(items))
      .catch(() => !cancelled && setFolders([]));
    return () => {
      cancelled = true;
    };
  }, [refreshNonce]);

  const setFilter = (key: "search" | "module_name" | "folder", value: string) =>
    setUrl({ [key]: value.trim() || null, page: null }, { replace: true });

  const selectedIds = rows.filter((r) => selected.has(r.id)).map((r) => r.id);
  const allSelected = rows.length > 0 && selectedIds.length === rows.length;

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const removeSelected = async () => {
    if (selectedIds.length === 0) return;
    setDeleting(true);
    try {
      if (selectedIds.length === 1) await deleteEmailTemplate(selectedIds[0]);
      else await massDeleteEmailTemplates(selectedIds);
      setSelected(new Set());
      setConfirmOpen(false);
      toastSuccess(t("deleted"));
      if (selectedIds.length === rows.length && pagination.current_page > 1) setPage(pagination.current_page - 1);
      setRefreshNonce((n) => n + 1);
    } catch (error) {
      toastApiError(error, t("deleteError"));
    } finally {
      setDeleting(false);
    }
  };

  const hasFilters = Boolean(search || moduleFilter || folderFilter);

  return (
    <div className="w-full shrink-0 space-y-4 py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">{t("listTitle")}</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{t("listSubtitle")}</p>
        </div>
        <AppButton size="md" onClick={() => router.push(routes.dashboard.settingsEmailTemplatesCreate)}>
          <Plus className="size-4" aria-hidden />
          {t("newTemplate")}
        </AppButton>
      </header>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800">
        <ListPageSearchField value={search} onCommit={(v) => setFilter("search", v)} placeholder={t("searchPlaceholder")} ariaLabel={t("searchPlaceholder")} className="w-full sm:w-80" />
        <CheckmarkSelect
          className="w-full sm:w-48"
          listLabel={t("colModule")}
          buttonAriaLabel={t("colModule")}
          options={modules.map((m) => ({ value: m.value, label: m.label }))}
          value={moduleFilter}
          onChange={(v) => setFilter("module_name", v)}
          emptyLabel={t("allModules")}
          clearable
          searchable
          portaled
        />
        <CheckmarkSelect
          className="w-full sm:w-48"
          listLabel={t("colFolder")}
          buttonAriaLabel={t("colFolder")}
          options={folders.map((f) => ({ value: f.value, label: f.label || f.value }))}
          value={folderFilter}
          onChange={(v) => setFilter("folder", v)}
          emptyLabel={t("allFolders")}
          clearable
          portaled
        />
        {selectedIds.length > 0 ? (
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-slate-500">{t("selected", { count: selectedIds.length })}</span>
            <AppButton variant="danger" onClick={() => setConfirmOpen(true)}>
              <Trash2 className="size-3.5" aria-hidden />
              {t("deleteSelected")}
            </AppButton>
          </div>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
        {loadError ? (
          <DashboardLoadErrorState title={t("loadError")} message={loadError} onRetry={() => setRefreshNonce((n) => n + 1)} fill={false} />
        ) : loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />)}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <DataTable>
                <DataTableHead>
                  <tr>
                    <DataTableTh compact>
                      <input type="checkbox" aria-label={t("selectAll")} checked={allSelected} disabled={rows.length === 0} onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))} className="size-4 accent-[color:var(--dash-accent)]" />
                    </DataTableTh>
                    <DataTableTh>{t("colName")}</DataTableTh>
                    <DataTableTh>{t("colModule")}</DataTableTh>
                    <DataTableTh>{t("colFolder")}</DataTableTh>
                    <DataTableTh>{t("colModifiedBy")}</DataTableTh>
                    <DataTableTh>{t("colLastModified")}</DataTableTh>
                    <DataTableTh>{t("colUsage")}</DataTableTh>
                  </tr>
                </DataTableHead>
                <DataTableBody>
                  {rows.length === 0 ? (
                    <DataTableEmptyRow colSpan={7} message={hasFilters ? t("emptyFiltered") : t("empty")} />
                  ) : (
                    rows.map((r) => {
                      const modifiedBy = emailUserName(r.modified_by ?? r.created_by);
                      return (
                        <DataTableRow key={r.id} clickable onClick={() => router.push(routes.dashboard.settingsEmailTemplateDetail(r.id))}>
                          <DataTableTd compact onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                            <input type="checkbox" aria-label={t("selectRow", { name: r.template_name })} checked={selected.has(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-[color:var(--dash-accent)]" />
                          </DataTableTd>
                          <DataTableTd>
                            <div className="max-w-xs">
                              <p className="truncate font-medium text-slate-900 dark:text-slate-100">{r.template_name}</p>
                              <p className="truncate text-xs text-slate-500">{r.subject}</p>
                            </div>
                          </DataTableTd>
                          <DataTableTd>{emailModuleLabel(r, modules)}</DataTableTd>
                          <DataTableTd>{r.folder || "—"}</DataTableTd>
                          <DataTableTd>
                            <span className="flex items-center gap-2">
                              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold uppercase text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                                {modifiedBy.slice(0, 1)}
                              </span>
                              {modifiedBy || "—"}
                            </span>
                          </DataTableTd>
                          <DataTableTd className="whitespace-nowrap">{formatFlexibleApiDate(r.modified_at ?? r.created_at, dateFmt)}</DataTableTd>
                          <DataTableTd>{r.usage_count ? r.usage_count : "—"}</DataTableTd>
                        </DataTableRow>
                      );
                    })
                  )}
                </DataTableBody>
              </DataTable>
            </div>
            {rows.length > 0 ? (
              <DataTablePaginationBar
                pagination={pagination}
                summary={t("pageLabel", { start: pageRange.start, end: pageRange.end, total: pagination.total_records })}
                prevLabel={t("prev")}
                nextLabel={t("next")}
                onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
                onNext={() => setPage(pagination.current_page + 1)}
                onPageSelect={(p) => setPage(p)}
                pageSizeControl={{
                  label: tList("rowsPerPage"),
                  listLabel: tList("rowsPerPage"),
                  value: pageSize,
                  options: pageSizeOptions,
                  onChange: setPageSize,
                  disabled: loading,
                }}
              />
            ) : null}
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={removeSelected}
        isBusy={deleting}
        title={t("deleteTitle")}
        body={selectedIds.length > 1 ? t("deleteManyBody", { count: selectedIds.length }) : t("deleteBody")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
      />
    </div>
  );
}
