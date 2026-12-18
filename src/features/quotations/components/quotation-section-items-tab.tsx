"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { useListUrlState } from "@/shared/hooks/use-list-url-state";
import { useSimpleListEmptyState } from "@/shared/hooks/use-simple-list-empty-state";
import { getApiErrorDisplayMessage } from "@/shared/feedback/app-toast";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import {
  AppButton,
  DashboardLoadErrorState,
  DataTablePaginationBar,
  ListPageEmptyStates,
  ListPageSearchField,
  SurfaceShell,
  listPageEmbeddedToolbarClassName,
  listPageRootClassName,
  listPageSurfaceShellClassName,
} from "@/shared/ui";

type ItemsPagination = Awaited<ReturnType<typeof fetchItemsPage>>["pagination"];

type Props = {
  addActionLabel?: string;
  onAdd?: (row: Item) => void;
  onAddMany?: (rows: Item[]) => void;
};

/** Embedded non-composite items list (`is_composite=false`) with multi-select and hover-to-add for quote Parts & Labour. */
export function QuotationSectionItemsTab({ addActionLabel, onAdd, onAddMany }: Props) {
  const t = useTranslations("Dashboard.items");
  const tList = useTranslations("Dashboard.list");
  const tDraft = useTranslations("Dashboard.quotations.draft");
  const { formatMoneyValue: moneyDisplay } = useOrgCurrency();
  const { page, pageSize, search, setUrl, setPage, setPageSize } = useListUrlState({ mode: "local" });

  const [items, setItems] = React.useState<Item[]>([]);
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(() => new Set());
  const [pagination, setPagination] = React.useState<ItemsPagination>({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
    next: null,
    previous: null,
  } as ItemsPagination);
  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);

  const commitSearch = React.useCallback(
    (q: string) => {
      const trimmed = q.trim();
      setUrl({ search: trimmed || null, page: null }, { replace: true });
    },
    [setUrl],
  );

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const { items: rows, pagination: p } = await fetchItemsPage(page, pageSize, {
          isComposite: false,
          search: search || undefined,
        });
        if (!cancelled) {
          setItems(rows);
          setPagination(p);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(getApiErrorDisplayMessage(error, t("loadError")));
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, pageSize, search, refreshNonce, t]);

  const { hideListChrome, listLoading, emptyStateKind } = useSimpleListEmptyState({
    loading,
    loadError,
    itemsLength: items.length,
    hasActiveFilters: Boolean(search.trim()),
  });
  const pageRange = getListPageRange(pagination);
  const addLabel = addActionLabel ?? "Add";
  const allPageSelected = items.length > 0 && items.every((r) => selectedIds.has(r.id));

  const toggleRow = React.useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAllPage = React.useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (items.every((r) => next.has(r.id))) {
        items.forEach((r) => next.delete(r.id));
      } else {
        items.forEach((r) => next.add(r.id));
      }
      return next;
    });
  }, [items]);

  const handleAddSelected = React.useCallback(() => {
    if (!onAddMany) return;
    const picked = items.filter((r) => selectedIds.has(r.id));
    if (picked.length === 0) return;
    onAddMany(picked);
    setSelectedIds(new Set());
  }, [items, onAddMany, selectedIds]);

  const tableColumns = React.useMemo(() => {
    const c = entityCol<Item>();
    return [
      ...(onAddMany
        ? [
            c.selection(
              "select",
              <input
                type="checkbox"
                aria-label={tDraft("partsLabourAddSelected")}
                checked={allPageSelected}
                onChange={toggleAllPage}
                className="size-4 cursor-pointer rounded border-slate-300 accent-blue-600"
              />,
              (row) => (
                <input
                  type="checkbox"
                  aria-label={row.name}
                  checked={selectedIds.has(row.id)}
                  onChange={() => toggleRow(row.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="size-4 cursor-pointer rounded border-slate-300 accent-blue-600"
                />
              ),
            ),
          ]
        : []),
      c.text("name", t("table.name"), (r) => r.name, {
        cellClassName: "font-medium text-slate-900 dark:text-slate-100",
      }),
      c.text(
        "type",
        t("table.type"),
        (r) => (resolveItemType(r.item_type) === "service" ? t("modal.itemTypeService") : t("modal.itemTypeGoods")),
        { cellClassName: "text-slate-600 dark:text-slate-400" },
      ),
      c.mono("sku", t("modal.sku"), (r) => r.sku || "—", {
        responsive: "lg",
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("cost", t("modal.costPrice"), (r) => moneyDisplay(r.cost_price), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("sell", t("modal.sellingPrice"), (r) => moneyDisplay(r.selling_price), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      ...(onAdd
        ? [
            c.actions("add", addLabel, (row) => (
              <AppButton
                type="button"
                variant="primary"
                size="sm"
                className="gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd(row);
                }}
              >
                <Plus className="size-3.5" aria-hidden />
                {addLabel}
              </AppButton>
            )),
          ]
        : []),
    ];
  }, [t, tDraft, moneyDisplay, onAdd, onAddMany, addLabel, allPageSelected, selectedIds, toggleAllPage, toggleRow]);

  return (
    <div className={listPageRootClassName({ embedded: true })}>
      <SurfaceShell className={listPageSurfaceShellClassName(hideListChrome, { embedded: true })}>
        <div className={listPageEmbeddedToolbarClassName()}>
          <ListPageSearchField
            value={search}
            onCommit={commitSearch}
            density="compact"
            className="min-w-0 flex-1 sm:max-w-xs"
          />
          {onAddMany && selectedIds.size > 0 ? (
            <div className="ml-auto flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {tDraft("partsLabourSelectedCount", { count: selectedIds.size })}
              </span>
              <AppButton type="button" variant="primary" size="sm" className="gap-1" onClick={handleAddSelected}>
                <Plus className="size-3.5" aria-hidden />
                {tDraft("partsLabourAddSelected")}
              </AppButton>
              <AppButton type="button" variant="secondary" size="sm" onClick={() => setSelectedIds(new Set())}>
                {tDraft("partsLabourClearSelection")}
              </AppButton>
            </div>
          ) : null}
        </div>
        {loadError ? (
          <DashboardLoadErrorState
            message={loadError}
            onRetry={() => setRefreshNonce((n) => n + 1)}
          />
        ) : listLoading ? (
          <div className="space-y-2 p-6">
            <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : items.length === 0 ? (
          <ListPageEmptyStates
            emptyStateKind={emptyStateKind}
            onboarding={{
              iconName: "items",
              title: t("emptyTitle"),
              description: t("emptyDescription"),
            }}
            onClearFilters={() => setUrl({ search: null, page: null }, { replace: true })}
          />
        ) : (
          <EntityDataTable
            columns={tableColumns}
            rows={items}
            fillHeight={false}
            getRowClassName={() => "group"}
          />
        )}

        {!loading && !loadError && items.length > 0 ? (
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
    </div>
  );
}
