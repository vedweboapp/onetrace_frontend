"use client";

import * as React from "react";
import { Pencil, Plus, ScanBarcode, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  deleteCompositeItem,
  fetchAllCompositeItemIds,
  fetchCompositeItemsPage,
} from "@/features/composite-items/api/composite-item.api";
import { fetchGroupsPage } from "@/features/groups/api/group.api";
import { fetchInstallationTypesPage } from "@/features/installation-types/api/installation-type.api";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { InstallationTypeChip } from "@/features/installation-types/components/installation-type-chip";
import { resolveInstallationTypeChipData } from "@/features/items/utils/item-installation-type.util";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { toastSuccess, getApiErrorDisplayMessage } from "@/shared/feedback/app-toast";
import { ListPageActionGroup, ModuleImportControl } from "@/shared/import";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useSimpleListEmptyState } from "@/shared/hooks/use-simple-list-empty-state";
import { hasListActiveFilters, useListUrlState } from "@/shared/hooks/use-list-url-state";
import { useListRowHighlight } from "@/shared/hooks/use-list-row-highlight";
import {
  DashboardLoadErrorState,
  AddButton,
  ConfirmDialog,
  DataTablePaginationBar,
  DataTableRowActionsMenu,
  ListPageEmptyStates,
  listPageSurfaceShellClassName,
  listPageRootClassName,
  listPageEmbeddedToolbarClassName,
  ListPageCard,
  ListPageCardGrid,
  ListPageCardSkeleton,
  ListPageHeader,
  ListPageSearchField,
  SurfaceShell,
  AppButton,
} from "@/shared/ui";
import { cn } from "@/core/utils/http.util";
import { buildDetailHrefWithListReturn, buildPathWithStoredBack } from "@/shared/utils/detail-from-list.util";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import {
  MassActionBar,
  buildCompositeItemMassUpdateFields,
  massSelectionColumn,
  useEntityListMassActions,
} from "@/shared/mass-actions";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { useOrgNumber } from "@/shared/number/use-org-number";
import { MaterialsCatalogueTabs } from "@/features/items/components/materials-catalogue-tabs";
import { useBarcodeJobsStore } from "@/features/items/store/barcode-jobs.store";
import { BarcodePrintTemplateModal } from "@/features/items/components/barcode-print-template-modal";
import { routes } from "@/shared/config/routes";

function installationTypeCell(row: CompositeItem) {
  const chip = resolveInstallationTypeChipData(row.installation_type);
  if (!chip) return <span className="text-sm text-slate-500">—</span>;
  return <InstallationTypeChip row={chip} />;
}

export type CompositeItemsPanelProps = {
  /** Embed inside another screen (e.g. quote Parts & Labour) — same UI, local list state. */
  embedded?: boolean;
  /** Override Materials route base for create/detail/edit links. */
  basePath?: string;
  /** Where detail/create should return; defaults to current list URL. */
  returnHref?: string;
  /** Label for optional row “Add” action (⋮). */
  addActionLabel?: string;
  onAdd?: (row: CompositeItem) => void;
  onAddMany?: (rows: CompositeItem[]) => void;
};

export function CompositeItemsPanel({
  embedded = false,
  basePath = routes.dashboard.compositeItems,
  returnHref,
  addActionLabel,
  onAdd,
  onAddMany,
}: CompositeItemsPanelProps = {}) {
  const t = useTranslations("Dashboard.compositeItems");
  const tList = useTranslations("Dashboard.list");
  const tItems = useTranslations("Dashboard.items");
  const tDraft = useTranslations("Dashboard.quotations.draft");
  const [embeddedSelectedIds, setEmbeddedSelectedIds] = React.useState<Set<number>>(() => new Set());
  const { formatMoneyValue: moneyDisplay } = useOrgCurrency();
  const { formatQuantity } = useOrgNumber();
  const dateFmt = useDashboardDateFormat();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { highlightClassName } = useListRowHighlight();
  const resourcePath = embedded ? basePath : pathname;

  const listHref = React.useMemo(() => {
    if (returnHref) return returnHref;
    const p = new URLSearchParams(searchParams.toString());
    p.delete("highlight");
    const qs = p.toString();
    return `${pathname}${qs ? `?${qs}` : ""}`;
  }, [pathname, returnHref, searchParams]);

  const openCompositeDetail = React.useCallback(
    (id: number) => {
      router.push(buildDetailHrefWithListReturn(`${resourcePath}/${id}`, listHref, id));
    },
    [listHref, resourcePath, router],
  );

  const {
    page,
    pageSize,
    listViewMode,
    search,
    setUrl,
    setPage,
    setPageSize,
    setListViewMode,
  } = useListUrlState({ mode: embedded ? "local" : "url" });

  const [items, setItems] = React.useState<CompositeItem[]>([]);
  const [pagination, setPagination] = React.useState({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
    next: null as string | null,
    previous: null as string | null,
  });

  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);

  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletingItem, setDeletingItem] = React.useState<CompositeItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const barcodeStarting = useBarcodeJobsStore((s) => s.starting);
  const startBarcodeGeneration = useBarcodeJobsStore((s) => s.startGeneration);
  const [barcodeModalOpen, setBarcodeModalOpen] = React.useState(false);

  const [groupOptions, setGroupOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [installationTypeOptions, setInstallationTypeOptions] = React.useState<
    { value: string; label: string }[]
  >([]);
  const [fetchMassOptions, setFetchMassOptions] = React.useState(false);

  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  React.useEffect(() => {
    if (!fetchMassOptions) return;
    let cancelled = false;
    (async () => {
      try {
        const [groupsRes, typesRes] = await Promise.all([
          fetchGroupsPage(1, 20, { dropdown: true }),
          fetchInstallationTypesPage(1, 20, { is_active: true, dropdown: true }),
        ]);
        if (cancelled) return;
        setGroupOptions(groupsRes.items.map((g) => ({ value: String(g.id), label: g.name })));
        setInstallationTypeOptions(
          typesRes.items.map((it) => ({
            value: String(it.id),
            label: it.installation_type?.trim() || `#${it.id}`,
          })),
        );
      } catch {
        if (!cancelled) {
          setGroupOptions([]);
          setInstallationTypeOptions([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchMassOptions]);

  const listFilters = React.useMemo(() => ({ search: search || undefined }), [search]);

  const massUpdateFields = React.useMemo(
    () =>
      buildCompositeItemMassUpdateFields(
        { groupOptions, installationTypeOptions },
        {
          name: t("modal.name"),
          sku: t("modal.sku"),
          quantity: t("modal.quantity"),
          costPrice: t("modal.costPrice"),
          sellingPrice: t("modal.sellingPrice"),
          group: t("modal.group"),
          installationType: t("modal.installationType"),
          isActive: t("table.status"),
          activeLabel: t("statusActive"),
          inactiveLabel: t("statusInactive"),
        },
      ),
    [t, groupOptions, installationTypeOptions],
  );

  const fetchAllIds = React.useCallback(() => fetchAllCompositeItemIds(listFilters), [listFilters]);

  const mass = useEntityListMassActions({
    resource: "compositeItems",
    totalRecords: pagination.total_records,
    pageItems: items,
    fetchAllIds,
    resetDeps: [pageSize, search],
    updateFields: massUpdateFields,
    onApplied: () => setRefreshNonce((n) => n + 1),
  });

  React.useEffect(() => {
    if (mass.selectedCount > 0) setFetchMassOptions(true);
  }, [mass.selectedCount]);

  const massSel = React.useMemo(() => massSelectionColumn(mass, items.length), [mass, items.length]);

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
        const { items: rows, pagination: p } = await fetchCompositeItemsPage(page, pageSize, {
          search: search || undefined,
        });
        if (!cancelled) {
          setItems(rows.filter((r) => r.is_composite === true));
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

  function openCreate() {
    router.push(buildPathWithStoredBack(`${resourcePath}/new`, listHref));
  }

  function openEdit(row: CompositeItem) {
    router.push(buildPathWithStoredBack(`${resourcePath}/${row.id}/edit`, listHref));
  }

  const addLabel = addActionLabel ?? "Add";
  const rowMenuItems = React.useCallback(
    (row: CompositeItem) => {
      type MenuItem = {
        id: string;
        label: string;
        icon?: typeof Pencil;
        tone?: "danger";
        onSelect: () => void;
      };
      const items: MenuItem[] = [
        {
          id: "edit",
          label: t("edit"),
          icon: Pencil,
          onSelect: () => openEdit(row),
        },
        {
          id: "delete",
          label: t("delete"),
          icon: Trash2,
          tone: "danger",
          onSelect: () => {
            setDeletingItem(row);
            setDeleteOpen(true);
          },
        },
      ];
      if (onAdd) {
        items.unshift({
          id: "add",
          label: addLabel,
          icon: Plus,
          onSelect: () => onAdd(row),
        });
      }
      return items;
    },
    [addLabel, onAdd, t],
  );

  function handleSaved() {
    setRefreshNonce((n) => n + 1);
  }

  async function confirmDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await deleteCompositeItem(deletingItem.id);
      toastSuccess(t("deletedToast"));
      setDeleteOpen(false);
      setDeletingItem(null);
      handleSaved();
    } catch {
      
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilters = hasListActiveFilters({ search });
  const { hideListChrome, listLoading, emptyStateKind, filtersActive } = useSimpleListEmptyState({
    loading,
    loadError,
    itemsLength: items.length,
    hasActiveFilters,
  });
  const pageRange = getListPageRange(pagination);
  const allEmbeddedSelected = items.length > 0 && items.every((r) => embeddedSelectedIds.has(r.id));

  const toggleEmbeddedRow = React.useCallback((id: number) => {
    setEmbeddedSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAllEmbedded = React.useCallback(() => {
    setEmbeddedSelectedIds((prev) => {
      const next = new Set(prev);
      if (items.every((r) => next.has(r.id))) {
        items.forEach((r) => next.delete(r.id));
      } else {
        items.forEach((r) => next.add(r.id));
      }
      return next;
    });
  }, [items]);

  const handleAddSelectedEmbedded = React.useCallback(() => {
    if (!onAddMany) return;
    const picked = items.filter((r) => embeddedSelectedIds.has(r.id));
    if (picked.length === 0) return;
    onAddMany(picked);
    setEmbeddedSelectedIds(new Set());
  }, [embeddedSelectedIds, items, onAddMany]);

  const tableColumns = React.useMemo(() => {
    const c = entityCol<CompositeItem>();
    if (embedded) {
      return [
        ...(onAddMany
          ? [
              c.selection(
                "select",
                <input
                  type="checkbox"
                  aria-label={tDraft("partsLabourAddSelected")}
                  checked={allEmbeddedSelected}
                  onChange={toggleAllEmbedded}
                  className="size-4 cursor-pointer rounded border-slate-300 accent-blue-600"
                />,
                (row) => (
                  <input
                    type="checkbox"
                    aria-label={row.name}
                    checked={embeddedSelectedIds.has(row.id)}
                    onChange={() => toggleEmbeddedRow(row.id)}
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
        c.custom("installationType", t("table.installationType"), (r) => installationTypeCell(r)),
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
        c.tabular("components", t("table.componentCount"), (r) => r.components?.length ?? 0, {
          responsive: "xl",
          cellClassName: "text-slate-600 dark:text-slate-400",
        }),
        ...(onAdd
          ? [
              c.actions("add", tDraft("partsLabourAddSelected"), (row) => (
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  className="!h-7 !px-2.5 text-xs whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    onAdd(row);
                  }}
                >
                  {tDraft("partsLabourAddSelected")}
                </AppButton>
              )),
            ]
          : []),
      ];
    }
    return [
      massSel.tableColumn,
      c.primary("name", t("table.name"), (r) => r.name),
      c.custom("installationType", t("table.installationType"), (r) => installationTypeCell(r)),
      c.mono("sku", t("modal.sku"), (r) => r.sku || "—", { cellClassName: "text-slate-600 dark:text-slate-400" }),
      c.tabular("qty", t("modal.quantity"), (r) => formatQuantity(r.quantity), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("cost", t("modal.costPrice"), (r) => moneyDisplay(r.cost_price), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("sell", t("modal.sellingPrice"), (r) => moneyDisplay(r.selling_price), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("components", t("table.componentCount"), (r) => r.components?.length ?? 0, {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.date("created", t("table.created"), (r) => r.created_at, dateFmt, {
        responsive: "lg",
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.actions("actions", tList("openRowActions"), (row) => (
        <DataTableRowActionsMenu
          menuAriaLabel={tList("openRowActions")}
          items={rowMenuItems(row)}
        />
      )),
    ];
  }, [t, tList, tDraft, dateFmt, massSel.tableColumn, formatQuantity, moneyDisplay, rowMenuItems, embedded, onAdd, onAddMany, addLabel, allEmbeddedSelected, embeddedSelectedIds, toggleAllEmbedded, toggleEmbeddedRow]);

  return (
    <div className={listPageRootClassName({ embedded })}>
      {embedded ? null : <MaterialsCatalogueTabs />}
      {embedded ? null : !hideListChrome ? (
        <ListPageHeader
          filtersActive={filtersActive}
          viewMode={listViewMode}
          onViewModeChange={setListViewMode}
          tableViewLabel={tList("tableView")}
          listViewLabel={tList("listView")}
          action={
            <ListPageActionGroup>
              <ModuleImportControl
                resource="compositeItems"
                moduleLabel={t("title")}
                onSuccess={() => setRefreshNonce((n) => n + 1)}
              />
              <AddButton type="button" onClick={openCreate} />
            </ListPageActionGroup>
          }
          controls={
            <div className="flex min-w-0 w-full flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <ListPageSearchField
                value={search}
                onCommit={commitSearch}
                className="sm:max-w-sm"
              />
            </div>
          }
        />
      ) : null}

      {!embedded && mass.selectedCount > 0 && !listLoading && !loadError ? (
        <MassActionBar
          selectedIds={mass.selectedIds}
          config={mass.config}
          updateFields={mass.updateFields}
          onSuccess={mass.handleMassSuccess}
          extraActions={
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              loading={barcodeStarting}
              disabled={barcodeStarting}
              onClick={() => setBarcodeModalOpen(true)}
            >
              <ScanBarcode className="size-3.5" aria-hidden />
              {tItems("barcode.generate")}
            </AppButton>
          }
        />
      ) : null}

      <BarcodePrintTemplateModal
        open={barcodeModalOpen}
        itemCount={mass.selectedIds.length}
        loading={barcodeStarting}
        onClose={() => setBarcodeModalOpen(false)}
        onConfirm={(template) => {
          setBarcodeModalOpen(false);
          void startBarcodeGeneration(
            mass.selectedIds,
            {
              readyToast: tItems("barcode.readyToast"),
              failedToast: tItems("barcode.failedToast"),
            },
            template,
          );
        }}
      />

      <SurfaceShell className={listPageSurfaceShellClassName(hideListChrome, { embedded })}>
        {embedded ? (
          <div className={listPageEmbeddedToolbarClassName()}>
            <ListPageSearchField
              value={search}
              onCommit={commitSearch}
              density="compact"
              className="min-w-0 flex-1 sm:max-w-xs"
            />
            {onAddMany && embeddedSelectedIds.size > 0 ? (
              <div className="ml-auto flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tDraft("partsLabourSelectedCount", { count: embeddedSelectedIds.size })}
                </span>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={handleAddSelectedEmbedded}
                >
                  {tDraft("partsLabourAddSelected")}
                </AppButton>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setEmbeddedSelectedIds(new Set())}
                >
                  {tDraft("partsLabourClearSelection")}
                </AppButton>
              </div>
            ) : null}
          </div>
        ) : null}
        {loadError ? (
          <DashboardLoadErrorState
            message={loadError}
            onRetry={() => setRefreshNonce((n) => n + 1)}
          />
        ) : listLoading ? (
          listViewMode === "list" ? (
            <div className="p-4 sm:p-6">
              <ListPageCardGrid>
                {Array.from({ length: 6 }, (_, i) => (
                  <ListPageCardSkeleton key={i} />
                ))}
              </ListPageCardGrid>
            </div>
          ) : (
            <div className="space-y-2 p-6">
              <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            </div>
          )
        ) : items.length === 0 ? (
          <ListPageEmptyStates
            emptyStateKind={emptyStateKind}
            onboarding={{
              iconName: "compositeItems",
              title: t("emptyTitle"),
              description: t("emptyDescription"),
            }}
            onClearFilters={() => setUrl({ search: null, page: null }, { replace: true })}
          />
        ) : listViewMode === "list" ? (
          <div className="p-4 sm:p-6">
            <ListPageCardGrid>
              {items.map((row) => (
                <ListPageCard
                  key={row.id}
                  dataListRowId={row.id}
                  className={highlightClassName(row.id)}
                  leading={massSel.cardLeading(row)}
                  title={row.name}
                  subtitle={row.sku ? <span className="font-mono text-xs">{row.sku}</span> : undefined}
                  description={`Qty: ${formatQuantity(row.quantity)} · Cost: ${moneyDisplay(row.cost_price)} · Sell: ${moneyDisplay(row.selling_price)}`}
                  footer={
                    <div className="flex w-full flex-wrap items-center justify-between gap-2">
                      {installationTypeCell(row)}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {tList("cardCreated", { date: dateFmt.format(new Date(row.created_at)) })}
                      </span>
                    </div>
                  }
                  onCardClick={embedded ? (onAdd ? () => onAdd(row) : undefined) : () => openCompositeDetail(row.id)}
                  menu={
                    <DataTableRowActionsMenu
                      menuAriaLabel={tList("openRowActions")}
                      items={rowMenuItems(row)}
                    />
                  }
                />
              ))}
            </ListPageCardGrid>
          </div>
        ) : (
          <EntityDataTable
            columns={tableColumns}
            rows={items}
            fillHeight={!embedded}
            onRowClick={embedded ? undefined : (row) => openCompositeDetail(row.id)}
            getRowClassName={(row) =>
              embedded ? `group ${highlightClassName(row.id) ?? ""}`.trim() : highlightClassName(row.id)
            }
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

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => (!deleting ? setDeleteOpen(false) : undefined)}
        onConfirm={() => void confirmDelete()}
        title={t("deleteConfirmTitle")}
        body={t("deleteConfirmBody")}
        highlight={deletingItem?.name}
        confirmLabel={t("confirmDelete")}
        cancelLabel={t("modal.cancel")}
        isBusy={deleting}
      />
    </div>
  );
}
