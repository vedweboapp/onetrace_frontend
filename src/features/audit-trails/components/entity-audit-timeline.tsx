"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { fetchAuditTrailsPage } from "@/features/audit-trails/api/audit-trail.api";
import type { AuditTrailEntry } from "@/features/audit-trails/types/audit-trail.types";
import {
  auditTrailActionLabel,
  auditTrailActorFromEntry,
  auditTrailHasFieldChanges,
  auditTrailOccurredAt,
  auditTrailPrimaryText,
  parseAuditTrailFieldChanges,
} from "@/features/audit-trails/utils/audit-trail-display.util";
import { AuditTrailActorChip } from "@/features/audit-trails/components/audit-trail-actor-chip";
import { AuditTrailFieldChangesModal } from "@/features/audit-trails/components/audit-trail-field-changes-modal";
import { DetailPagePadding } from "@/shared/components/layout/detail-metric-card";
import {
  detailTabEmptyClassName,
  detailTabErrorClassName,
  detailTabSectionClassName,
  detailTabTableBodyClassName,
  detailTabTitleClassName,
} from "@/shared/components/layout/detail-tab-layout";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";
import {
  DataTablePaginationBar,
  DataTableScroll,
  DataTableTextModeToggle,
  useDataTableTextModeStore,
} from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

type PaginationState = {
  total_records: number;
  total_pages: number;
  current_page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
};

const EMPTY_PAGINATION: PaginationState = {
  total_records: 0,
  total_pages: 1,
  current_page: 1,
  page_size: 20,
  next: null,
  previous: null,
};

type Props = {
  module: string;
  objectId: number;
  /** Optional mass-action scope — only sent when explicitly provided. */
  massActionIds?: number | number[] | string;
  dateFmt: Intl.DateTimeFormat;
  /** Optional panel title override. */
  title?: string;
};

export function EntityAuditTimeline({
  module,
  objectId,
  massActionIds,
  dateFmt,
  title,
}: Props) {
  const t = useTranslations("Dashboard.auditTrails");
  const textMode = useDataTableTextModeStore((s) => s.textMode);
  const wrap = textMode === "wrap";
  const cellTextClass = wrap ? "whitespace-normal break-words" : "whitespace-nowrap";

  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [items, setItems] = React.useState<AuditTrailEntry[]>([]);
  const [pagination, setPagination] = React.useState<PaginationState>(EMPTY_PAGINATION);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [selected, setSelected] = React.useState<AuditTrailEntry | null>(null);

  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  React.useEffect(() => {
    setPage(1);
  }, [module, objectId, massActionIds, pageSize]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const result = await fetchAuditTrailsPage(page, pageSize, {
          module,
          object_id: objectId,
          ...(massActionIds != null ? { mass_action_ids: massActionIds } : {}),
        });
        if (cancelled) return;
        setItems(result.items);
        setPagination(result.pagination ?? { ...EMPTY_PAGINATION, page_size: pageSize, current_page: page });
      } catch {
        if (!cancelled) {
          setError(t("timeline.loadError"));
          setItems([]);
          setPagination({ ...EMPTY_PAGINATION, page_size: pageSize, current_page: page });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [module, objectId, massActionIds, page, pageSize, t]);

  const pageRange = getListPageRange(pagination);
  const showTable = !loading && !error && items.length > 0;

  return (
    <DetailPagePadding>
      <section className={cn(detailTabSectionClassName, "overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950")}>
        <div className={cn(detailTabTitleClassName, "flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800")}>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            {title ?? t("timeline.title")}
          </h2>
          {showTable ? (
            <DataTableTextModeToggle variant="header" className="shrink-0" />
          ) : null}
        </div>

        <div className={detailTabTableBodyClassName}>
          {loading ? (
            <div className="space-y-2 p-4 sm:p-6">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : error ? (
            <p className={detailTabErrorClassName}>{error}</p>
          ) : items.length === 0 ? (
            <p className={detailTabEmptyClassName}>{t("timeline.empty")}</p>
          ) : (
            <DataTableScroll className="min-h-0">
              <table className="w-full min-w-max border-collapse table-auto text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3 sm:px-6">{t("table.when")}</th>
                    <th className="whitespace-nowrap px-4 py-3 sm:px-6">{t("table.changedBy")}</th>
                    <th className="whitespace-nowrap px-4 py-3 sm:px-6">{t("table.action")}</th>
                    <th className="whitespace-nowrap px-4 py-3 sm:px-6">{t("table.description")}</th>
                    <th className="whitespace-nowrap px-4 py-3 pr-12 sm:px-6">{t("table.changes")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((row, index) => {
                    const actor = auditTrailActorFromEntry(row);
                    const when = auditTrailOccurredAt(row);
                    const action = auditTrailActionLabel(row) || "—";
                    const description = auditTrailPrimaryText(row) || t("timeline.event");
                    const changeCount = parseAuditTrailFieldChanges(row.changes).length;
                    const hasChanges = auditTrailHasFieldChanges(row);
                    const ip = row.ip_address?.trim();

                    return (
                      <tr
                        key={`${row.id ?? "row"}-${index}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40"
                      >
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-200 sm:px-6">
                          {when ? formatFlexibleApiDate(when, dateFmt) : "—"}
                        </td>
                        <td className={cn("px-4 py-3 sm:px-6", cellTextClass)}>
                          <AuditTrailActorChip
                            actor={actor}
                            fallbackName={t("unknownUser")}
                            ip={ip}
                            ipLabel={ip ? t("table.ip", { ip }) : undefined}
                            nameClassName={cellTextClass}
                          />
                        </td>
                        <td className="px-4 py-3 sm:px-6">
                          <span
                            className={cn(
                              "inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300",
                              cellTextClass,
                            )}
                          >
                            {action}
                          </span>
                        </td>
                        <td className={cn("max-w-[28rem] px-4 py-3 text-slate-700 dark:text-slate-200 sm:px-6", cellTextClass)}>
                          <span className={cn("block", wrap ? "" : "truncate")} title={description}>
                            {description}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 pr-12 sm:px-6">
                          {hasChanges ? (
                            <button
                              type="button"
                              className="text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400"
                              onClick={() => setSelected(row)}
                            >
                              {t("table.viewChanges", { count: changeCount })}
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </DataTableScroll>
          )}

          {showTable ? (
            <DataTablePaginationBar
              pagination={pagination}
              summary={t("pageLabel", {
                start: pageRange.start,
                end: pageRange.end,
                total: pagination.total_records,
              })}
              prevLabel={t("prev")}
              nextLabel={t("next")}
              onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
              onNext={() => setPage(Math.min(pagination.total_pages, pagination.current_page + 1))}
              onPageSelect={(p) => setPage(p)}
              pageSizeControl={{
                label: t("rowsPerPage"),
                listLabel: t("rowsPerPage"),
                value: pageSize,
                options: pageSizeOptions,
                onChange: (next) => {
                  setPageSize(next);
                  setPage(1);
                },
                disabled: loading,
              }}
            />
          ) : null}
        </div>
      </section>

      <AuditTrailFieldChangesModal
        entry={selected}
        dateFmt={dateFmt}
        open={selected != null}
        onClose={() => setSelected(null)}
      />
    </DetailPagePadding>
  );
}
