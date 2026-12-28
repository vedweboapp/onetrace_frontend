"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { toastError, toastSuccess } from "@/shared/feedback/app-toast";
import {
  AppButton, CheckmarkSelect, ConfirmDialog, DashboardLoadErrorState, DataTable, DataTableBody, DataTableEmptyRow,
  DataTableHead, DataTableRow, DataTableTd, DataTableTh, ListPageSearchField,
} from "@/shared/ui";
import { deleteEmailTemplates, fetchEmailTemplates } from "@/features/email-templates/api/email-template.api";
import { useEmailModules } from "@/features/email-templates/hooks/use-email-modules";
import type { EmailTemplate } from "@/features/email-templates/types/email-template.types";
import { formatEmailDate } from "@/features/email-templates/utils/email-html.util";

export function EmailTemplatesList() {
  const t = useTranslations("Dashboard.emailTemplates");
  const locale = useLocale();
  const router = useRouter();
  const { modules } = useEmailModules();
  const [rows, setRows] = React.useState<EmailTemplate[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [moduleFilter, setModuleFilter] = React.useState("");
  const [folderFilter, setFolderFilter] = React.useState("");
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    fetchEmailTemplates()
      .then((items) => !cancelled && setRows(items))
      .catch(() => !cancelled && setError(true))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setLoading(true);
    setError(false);
    setAttempt((n) => n + 1);
  };

  const moduleLabel = (row: EmailTemplate) => modules.find((m) => m.value === row.module)?.label ?? row.moduleLabel ?? row.module;

  const folders = React.useMemo(
    () => Array.from(new Set(rows.map((r) => r.folder).filter(Boolean))).sort().map((f) => ({ value: f, label: f })),
    [rows],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!q || r.name.toLowerCase().includes(q)) &&
        (!moduleFilter || r.module === moduleFilter) &&
        (!folderFilter || r.folder === folderFilter),
    );
  }, [rows, search, moduleFilter, folderFilter]);

  const selectedIds = filtered.filter((r) => selected.has(r.id)).map((r) => r.id);
  const allSelected = filtered.length > 0 && selectedIds.length === filtered.length;

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const removeSelected = async () => {
    setDeleting(true);
    try {
      await deleteEmailTemplates(selectedIds);
      setRows((prev) => prev.filter((r) => !selectedIds.includes(r.id)));
      setSelected(new Set());
      setConfirmOpen(false);
      toastSuccess(t("deleted"));
    } catch {
      toastError(t("saveError"));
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
        <ListPageSearchField value={search} onCommit={setSearch} placeholder={t("searchPlaceholder")} ariaLabel={t("searchPlaceholder")} debounceMs={200} className="w-full sm:w-80" />
        <CheckmarkSelect
          className="w-full sm:w-48"
          listLabel={t("colModule")}
          buttonAriaLabel={t("colModule")}
          options={modules.map((m) => ({ value: m.value, label: m.label }))}
          value={moduleFilter}
          onChange={setModuleFilter}
          emptyLabel={t("allModules")}
          clearable
          searchable
          portaled
        />
        <CheckmarkSelect
          className="w-full sm:w-48"
          listLabel={t("colFolder")}
          buttonAriaLabel={t("colFolder")}
          options={folders}
          value={folderFilter}
          onChange={setFolderFilter}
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

      <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
        {error ? (
          <DashboardLoadErrorState title={t("loadError")} onRetry={retry} fill={false} />
        ) : loading ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => <div key={i} className="h-10 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />)}
          </div>
        ) : (
          <DataTable>
            <DataTableHead>
              <tr>
                <DataTableTh compact>
                  <input type="checkbox" aria-label={t("selectAll")} checked={allSelected} disabled={filtered.length === 0} onChange={() => setSelected(allSelected ? new Set() : new Set(filtered.map((r) => r.id)))} className="size-4 accent-[color:var(--dash-accent)]" />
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
              {filtered.length === 0 ? (
                <DataTableEmptyRow colSpan={7} message={hasFilters ? t("emptyFiltered") : t("empty")} />
              ) : (
                filtered.map((r) => (
                  <DataTableRow key={r.id} clickable onClick={() => router.push(routes.dashboard.settingsEmailTemplateDetail(r.id))}>
                    <DataTableTd compact onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={t("selectRow", { name: r.name })} checked={selected.has(r.id)} onChange={() => toggle(r.id)} className="size-4 accent-[color:var(--dash-accent)]" />
                    </DataTableTd>
                    <DataTableTd>
                      <div className="max-w-xs">
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">{r.name}</p>
                        <p className="truncate text-xs text-slate-500">{r.subject}</p>
                      </div>
                    </DataTableTd>
                    <DataTableTd>{moduleLabel(r)}</DataTableTd>
                    <DataTableTd>{r.folder || "—"}</DataTableTd>
                    <DataTableTd>
                      <span className="flex items-center gap-2">
                        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-semibold uppercase text-slate-600 dark:bg-slate-700 dark:text-slate-200">
                          {r.modifiedBy ? r.modifiedBy.slice(0, 1) : ""}
                        </span>
                        {r.modifiedBy || "—"}
                      </span>
                    </DataTableTd>
                    <DataTableTd className="whitespace-nowrap">{formatEmailDate(r.updatedAt, locale)}</DataTableTd>
                    <DataTableTd>{r.usage > 0 ? r.usage : "—"}</DataTableTd>
                  </DataTableRow>
                ))
              )}
            </DataTableBody>
          </DataTable>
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
