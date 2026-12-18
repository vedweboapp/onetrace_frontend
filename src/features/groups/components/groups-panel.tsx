"use client";

import * as React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { deleteGroup, fetchAllGroupIds, fetchGroupsPage } from "@/features/groups/api/group.api";
import type { Group } from "@/features/groups/types/group.types";
import { DetailEntityLink, EntityDataTable, entityCol } from "@/shared/components/entity";
import { settingsDetailUserLabel } from "@/shared/components/settings/settings-detail-view";
import { toastSuccess, getApiErrorDisplayMessage } from "@/shared/feedback/app-toast";
import { ListPageActionGroup, ModuleImportControl } from "@/shared/import";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useSimpleListEmptyState } from "@/shared/hooks/use-simple-list-empty-state";
import { hasListActiveFilters, useListUrlState } from "@/shared/hooks/use-list-url-state";
import { useListRowHighlight } from "@/shared/hooks/use-list-row-highlight";
import {
  DashboardLoadErrorState,
  ActiveStatusBadge,
  AddButton,
  ConfirmDialog,
  DataTablePaginationBar,
  ListPageEmptyStates,
  listPageSurfaceShellClassName,
  listPageRootClassName,
  listPageEmbeddedToolbarClassName,
  DataTableRowActionsMenu,
  ListPageCard,
  ListPageCardGrid,
  ListPageCardSkeleton,
  ListPageHeader,
  ListPageSearchField,
  SurfaceShell,
} from "@/shared/ui";
import { buildDetailHrefWithListReturn, buildPathWithStoredBack } from "@/shared/utils/detail-from-list.util";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import {
  MassActionBar,
  buildGroupMassUpdateFields,
  massSelectionColumn,
  useEntityListMassActions,
} from "@/shared/mass-actions";
import { MaterialsCatalogueTabs } from "@/features/items/components/materials-catalogue-tabs";
import { startGroupNavTrail } from "@/features/groups/utils/group-breadcrumb.util";
import { routes } from "@/shared/config/routes";

export type GroupsPanelProps = {
  /** Embed inside another screen (e.g. quote Parts & Labour) — same UI, local list state. */
  embedded?: boolean;
  basePath?: string;
  returnHref?: string;
  /** When set (embedded), open detail in-host instead of navigating away. */
  onOpenDetail?: (group: Group) => void;
};

export function GroupsPanel({
  embedded = false,
  basePath = routes.dashboard.groups,
  returnHref,
  onOpenDetail,
}: GroupsPanelProps = {}) {
  const t = useTranslations("Dashboard.groups");
  const tList = useTranslations("Dashboard.list");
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

  const { page, pageSize, listViewMode, search, setUrl, setPage, setPageSize, setListViewMode } =
    useListUrlState({ mode: embedded ? "local" : "url" });

  const [items, setItems] = React.useState<Group[]>([]);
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
  const [deletingGroup, setDeletingGroup] = React.useState<Group | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  const listFilters = React.useMemo(() => ({ search: search || undefined }), [search]);

  const massUpdateFields = React.useMemo(
    () =>
      buildGroupMassUpdateFields({
        name: t("modal.name"),
        isActive: t("table.status"),
        activeLabel: t("statusActive"),
        inactiveLabel: t("statusInactive"),
      }),
    [t],
  );

  const fetchAllIds = React.useCallback(() => fetchAllGroupIds(listFilters), [listFilters]);

  const mass = useEntityListMassActions({
    resource: "groups",
    totalRecords: pagination.total_records,
    pageItems: items,
    fetchAllIds,
    resetDeps: [pageSize, search],
    updateFields: massUpdateFields,
    onApplied: () => setRefreshNonce((n) => n + 1),
  });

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
        const { items: nextItems, pagination: p } = await fetchGroupsPage(page, pageSize, {
          search: search || undefined,
        });
        if (!cancelled) {
          setItems(nextItems);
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

  const hasActiveFilters = hasListActiveFilters({ search });
  const { hideListChrome, listLoading, emptyStateKind, filtersActive } = useSimpleListEmptyState({
    loading,
    loadError,
    itemsLength: items.length,
    hasActiveFilters,
  });
  const pageRange = getListPageRange(pagination);

  const openGroupDetail = React.useCallback(
    (id: number, name?: string) => {
      const group = items.find((row) => row.id === id);
      if (onOpenDetail) {
        startGroupNavTrail({ id, name: name?.trim() || group?.name?.trim() || `#${id}` });
        onOpenDetail(group ?? ({ id, name: name?.trim() || `#${id}` } as Group));
        return;
      }
      startGroupNavTrail({ id, name: name?.trim() || `#${id}` });
      router.push(buildDetailHrefWithListReturn(`${resourcePath}/${id}`, listHref, id));
    },
    [items, listHref, onOpenDetail, resourcePath, router],
  );

  function openCreate() {
    router.push(buildPathWithStoredBack(`${resourcePath}/new`, listHref));
  }

  function openEdit(row: Group) {
    router.push(buildPathWithStoredBack(`${resourcePath}/${row.id}/edit`, listHref));
  }

  function handleSaved() {
    setRefreshNonce((n) => n + 1);
  }

  async function confirmDelete() {
    if (!deletingGroup) return;
    setDeleting(true);
    try {
      await deleteGroup(deletingGroup.id);
      toastSuccess(t("deletedToast"));
      setDeleteOpen(false);
      setDeletingGroup(null);
      handleSaved();
    } catch {
      
    } finally {
      setDeleting(false);
    }
  }

  const tableColumns = React.useMemo(() => {
    const c = entityCol<Group>();
    return [
      massSel.tableColumn,
      c.custom(
        "name",
        t("table.name"),
        (r) => (
          <DetailEntityLink
            href={buildDetailHrefWithListReturn(`${resourcePath}/${r.id}`, listHref, r.id)}
            className="font-semibold"
            onClick={(event) => {
              event.stopPropagation();
              if (onOpenDetail) {
                event.preventDefault();
                openGroupDetail(r.id, r.name);
              } else {
                startGroupNavTrail({ id: r.id, name: r.name });
              }
            }}
          >
            {r.name}
          </DetailEntityLink>
        ),
      ),
      c.date("created", t("table.created"), (r) => r.created_at, dateFmt, {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.text("createdBy", t("table.createdBy"), (r) => settingsDetailUserLabel(r.created_by), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
    ];
  }, [t, dateFmt, massSel.tableColumn, resourcePath, listHref, onOpenDetail, openGroupDetail]);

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
                resource="groups"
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
        />
      ) : null}

      <SurfaceShell className={listPageSurfaceShellClassName(hideListChrome, { embedded })}>
        {embedded ? (
          <div className={listPageEmbeddedToolbarClassName()}>
            <ListPageSearchField
              value={search}
              onCommit={commitSearch}
              density="compact"
              className="min-w-0 flex-1 sm:max-w-xs"
            />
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
              iconName: "groups",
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
                  subtitle={settingsDetailUserLabel(row.created_by)}
                  footer={
                    <div className="flex w-full flex-wrap items-center justify-between gap-3">
                      <ActiveStatusBadge
                        active={row.is_active}
                        label={row.is_active ? t("statusActive") : t("statusInactive")}
                      />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {tList("cardCreated", { date: dateFmt.format(new Date(row.created_at)) })}
                      </span>
                    </div>
                  }
                  onCardClick={() => openGroupDetail(row.id, row.name)}
                  menu={
                    <DataTableRowActionsMenu
                      menuAriaLabel={tList("openRowActions")}
                      items={[
                        {
                          id: "edit",
                          label: t("edit"),
                          icon: Pencil,
                          onSelect: () => void openEdit(row),
                        },
                        {
                          id: "delete",
                          label: t("delete"),
                          icon: Trash2,
                          tone: "danger",
                          onSelect: () => {
                            setDeletingGroup(row);
                            setDeleteOpen(true);
                          },
                        },
                      ]}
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
            onRowClick={(row) => openGroupDetail(row.id, row.name)}
            getRowClassName={(row) => highlightClassName(row.id)}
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
        highlight={deletingGroup?.name}
        confirmLabel={t("confirmDelete")}
        cancelLabel={t("modal.cancel")}
        isBusy={deleting}
      />
    </div>
  );
}
