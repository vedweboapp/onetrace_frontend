"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Mail, Pencil, Power, PowerOff, Star, Trash2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { getApiErrorDisplayMessage, toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useListUrlState } from "@/shared/hooks/use-list-url-state";
import { useSimpleListEmptyState } from "@/shared/hooks/use-simple-list-empty-state";
import { listMassSelectionRowCheckboxClassName } from "@/shared/mass-actions/use-list-mass-selection";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import {
  ActiveStatusBadge, AddButton, AppButton, CheckmarkSelect, ConfirmDialog, DashboardLoadErrorState,
  DataTablePaginationBar, DataTableRowActionsMenu, type DataTableRowMenuItem, ListPageCard, ListPageCardFooter,
  ListPageCardGrid, ListPageCardSkeleton, ListPageEmptyStates, ListPageHeader, ListPageSearchField, SurfaceShell,
  listPageCardScrollClassName, listPageRootClassName, listPageSurfaceShellClassName,
} from "@/shared/ui";
import {
  deleteEmailTemplate, fetchEmailTemplatesPage, updateEmailTemplate,
} from "@/features/email-templates/api/email-template.api";
import { EmailTemplateDefaultBadge } from "@/features/email-templates/components/email-template-default-badge";
import { useEmailModules } from "@/features/email-templates/hooks/use-email-modules";
import type {
  EmailTemplate, EmailTemplatePagination, EmailTemplateUpdatePayload,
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
  const { page, pageSize, listViewMode, search, setUrl, setPage, setPageSize, setListViewMode } = useListUrlState();
  const moduleFilter = searchParams.get("module_name") ?? "";
  const statusParam = searchParams.get("is_active") ?? "";
  const statusFilter = statusParam === "true" || statusParam === "false" ? statusParam : "";

  const [rows, setRows] = React.useState<EmailTemplate[]>([]);
  const [pagination, setPagination] = React.useState<EmailTemplatePagination>(EMPTY_PAGINATION);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [deleteTargets, setDeleteTargets] = React.useState<EmailTemplate[]>([]);
  const [deleting, setDeleting] = React.useState(false);
  const [busyId, setBusyId] = React.useState<number | null>(null);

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
          is_active: statusFilter ? statusFilter === "true" : undefined,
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
  }, [page, pageSize, search, moduleFilter, statusFilter, refreshNonce, setPage, t]);

  const setFilter = (key: "search" | "module_name" | "is_active", value: string) =>
    setUrl({ [key]: value.trim() || null, page: null }, { replace: true });

  const selectedRows = rows.filter((r) => selected.has(r.id));
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;

  const toggle = React.useCallback((id: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const updateRow = React.useCallback(
    async (row: EmailTemplate, body: EmailTemplateUpdatePayload, success: string) => {
      setBusyId(row.id);
      try {
        await updateEmailTemplate(row.id, body);
        toastSuccess(success);
        setRefreshNonce((n) => n + 1);
      } catch (error) {
        toastApiError(error, t("toggleActiveError"));
      } finally {
        setBusyId(null);
      }
    },
    [t],
  );

  const confirmDelete = async () => {
    if (deleteTargets.length === 0) return;
    setDeleting(true);
    const results = await Promise.allSettled(deleteTargets.map((r) => deleteEmailTemplate(r.id)));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) toastApiError(failed.reason, t("deleteError"));
    else toastSuccess(t("deleted"));
    setDeleteTargets([]);
    setSelected(new Set());
    setDeleting(false);
    if (!failed && deleteTargets.length === rows.length && pagination.current_page > 1) {
      setPage(pagination.current_page - 1);
    }
    setRefreshNonce((n) => n + 1);
  };

  const rowMenu = React.useCallback(
    (row: EmailTemplate) => {
      const busy = busyId === row.id;
      const items: DataTableRowMenuItem[] = [
        {
          id: "edit",
          label: t("edit"),
          icon: Pencil,
          onSelect: () => router.push(routes.dashboard.settingsEmailTemplateEdit(row.id)),
        },
      ];
      if (row.is_active && !row.is_default) {
        items.push({
          id: "default",
          label: t("setDefault"),
          icon: Star,
          disabled: busy,
          onSelect: () => void updateRow(row, { is_default: true }, t("defaultSetToast")),
        });
      }
      items.push(
        row.is_active
          ? {
              id: "deactivate",
              label: t("deactivate"),
              icon: PowerOff,
              disabled: busy,
              onSelect: () => void updateRow(row, { is_active: false, is_default: false }, t("deactivatedToast")),
            }
          : {
              id: "activate",
              label: t("activate"),
              icon: Power,
              disabled: busy,
              onSelect: () => void updateRow(row, { is_active: true }, t("activatedToast")),
            },
        { id: "delete", label: t("delete"), icon: Trash2, tone: "danger", onSelect: () => setDeleteTargets([row]) },
      );
      return <DataTableRowActionsMenu menuAriaLabel={tList("openRowActions")} items={items} />;
    },
    [busyId, router, t, tList, updateRow],
  );

  const columns = React.useMemo(() => {
    const c = entityCol<EmailTemplate>();
    return [
      c.selection(
        "select",
        (
          <input
            type="checkbox"
            className={listMassSelectionRowCheckboxClassName}
            aria-label={t("selectAll")}
            checked={allSelected}
            disabled={rows.length === 0}
            onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))}
          />
        ),
        (row) => (
          <input
            type="checkbox"
            className={listMassSelectionRowCheckboxClassName}
            aria-label={t("selectRow", { name: row.template_name })}
            checked={selected.has(row.id)}
            onChange={() => toggle(row.id)}
          />
        ),
        { narrow: true },
      ),
      c.custom("template_name", t("colName"), (row) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-slate-900 dark:text-slate-100">{row.template_name}</span>
          {row.is_default ? <EmailTemplateDefaultBadge /> : null}
        </span>
      )),
      c.truncate("subject", t("subject"), (row) => row.subject || "—", { title: (row) => row.subject || undefined }),
      c.text("module_name", t("colModule"), (row) => emailModuleLabel(row, modules) || "—"),
      c.status("is_active", t("status"), (row) => row.is_active, t("active"), t("inactive")),
      c.truncate("modified_by", t("colModifiedBy"), (row) => emailUserName(row.modified_by ?? row.created_by) || "—", {
        responsive: "md",
      }),
      c.date("modified_at", t("colLastModified"), (row) => row.modified_at ?? row.created_at, dateFmt, {
        responsive: "lg",
      }),
      c.actions("actions", t("actions"), rowMenu),
    ];
  }, [allSelected, dateFmt, modules, rowMenu, rows, selected, t, toggle]);

  const { hideListChrome, listLoading, emptyStateKind, filtersActive } = useSimpleListEmptyState({
    loading,
    loadError,
    itemsLength: rows.length,
    hasActiveFilters: Boolean(search || moduleFilter || statusFilter),
  });

  const openDetail = (row: EmailTemplate) => router.push(routes.dashboard.settingsEmailTemplateDetail(row.id));

  return (
    <div className={listPageRootClassName()}>
      {!hideListChrome ? (
        <ListPageHeader
          filtersActive={filtersActive}
          viewMode={listViewMode}
          onViewModeChange={setListViewMode}
          tableViewLabel={tList("tableView")}
          listViewLabel={tList("listView")}
          action={<AddButton type="button" onClick={() => router.push(routes.dashboard.settingsEmailTemplatesCreate)} />}
          controls={
            <div className="flex min-w-0 w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <ListPageSearchField
                value={search}
                onCommit={(v) => setFilter("search", v)}
                placeholder={t("searchPlaceholder")}
                ariaLabel={t("searchPlaceholder")}
                className="sm:max-w-sm"
              />
              <CheckmarkSelect
                className="w-full min-w-0 sm:w-44"
                listLabel={t("colModule")}
                buttonAriaLabel={t("colModule")}
                options={modules.map((m) => ({ value: m.value, label: m.label }))}
                value={moduleFilter}
                onChange={(v) => setFilter("module_name", v)}
                emptyLabel={t("allModules")}
                clearable
                clearAriaLabel={tList("clearFilter")}
                searchable
                portaled
              />
              <CheckmarkSelect
                className="w-full min-w-0 sm:w-40"
                listLabel={t("status")}
                buttonAriaLabel={t("status")}
                options={[
                  { value: "true", label: t("active") },
                  { value: "false", label: t("inactive") },
                ]}
                value={statusFilter}
                onChange={(v) => setFilter("is_active", v)}
                emptyLabel={t("allStatuses")}
                clearable
                clearAriaLabel={tList("clearFilter")}
                portaled
              />
            </div>
          }
        />
      ) : null}

      {selectedRows.length > 0 && !listLoading && !loadError ? (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2 dark:border-slate-800">
          <span className="text-sm text-slate-600 dark:text-slate-300">{t("selected", { count: selectedRows.length })}</span>
          <AppButton type="button" variant="danger" size="sm" onClick={() => setDeleteTargets(selectedRows)}>
            <Trash2 className="size-3.5" aria-hidden />
            {t("deleteSelected")}
          </AppButton>
        </div>
      ) : null}

      <SurfaceShell className={listPageSurfaceShellClassName(hideListChrome)}>
        {loadError ? (
          <DashboardLoadErrorState message={loadError} onRetry={() => setRefreshNonce((n) => n + 1)} />
        ) : listLoading ? (
          listViewMode === "list" ? (
            <div className={listPageCardScrollClassName()}>
              <ListPageCardGrid>
                {Array.from({ length: 6 }, (_, i) => <ListPageCardSkeleton key={i} />)}
              </ListPageCardGrid>
            </div>
          ) : (
            <div className="space-y-2 p-6">
              {[0, 1, 2].map((i) => <div key={i} className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />)}
            </div>
          )
        ) : rows.length === 0 ? (
          <ListPageEmptyStates
            emptyStateKind={emptyStateKind}
            onboarding={{ icon: Mail, title: t("empty"), description: t("listSubtitle") }}
            onClearFilters={() => setUrl({ search: null, module_name: null, is_active: null, page: null }, { replace: true })}
          />
        ) : listViewMode === "list" ? (
          <div className={listPageCardScrollClassName()}>
            <ListPageCardGrid>
              {rows.map((row) => (
                <ListPageCard
                  key={row.id}
                  dataListRowId={row.id}
                  leading={
                    <input
                      type="checkbox"
                      className={listMassSelectionRowCheckboxClassName}
                      aria-label={t("selectRow", { name: row.template_name })}
                      checked={selected.has(row.id)}
                      onChange={() => toggle(row.id)}
                    />
                  }
                  title={row.template_name}
                  subtitle={row.subject || undefined}
                  badge={row.is_default ? <EmailTemplateDefaultBadge /> : undefined}
                  meta={emailModuleLabel(row, modules)}
                  footer={
                    <ListPageCardFooter
                      start={<ActiveStatusBadge active={row.is_active} label={row.is_active ? t("active") : t("inactive")} />}
                      end={
                        <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {formatFlexibleApiDate(row.modified_at ?? row.created_at, dateFmt)}
                        </span>
                      }
                    />
                  }
                  onCardClick={() => openDetail(row)}
                  menu={rowMenu(row)}
                />
              ))}
            </ListPageCardGrid>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <EntityDataTable columns={columns} rows={rows} onRowClick={openDetail} />
          </div>
        )}

        {!listLoading && !loadError && rows.length > 0 ? (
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
      </SurfaceShell>

      <ConfirmDialog
        open={deleteTargets.length > 0}
        onClose={() => (!deleting ? setDeleteTargets([]) : undefined)}
        onConfirm={() => void confirmDelete()}
        isBusy={deleting}
        title={t("deleteTitle")}
        body={deleteTargets.length > 1 ? t("deleteManyBody", { count: deleteTargets.length }) : t("deleteBody")}
        highlight={deleteTargets.length === 1 ? deleteTargets[0].template_name : undefined}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
      />
    </div>
  );
}
