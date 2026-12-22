"use client";

import * as React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { deleteRole, fetchRolesList } from "@/features/settings/roles/api/role.api";
import type { Role } from "@/features/settings/roles/types/role.types";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { useListUrlState } from "@/shared/hooks/use-list-url-state";
import {
  AddButton,
  ConfirmDialog,
  DataTableRowActionsMenu,
  DashboardEmptyState,
  DashboardLoadErrorState,
  listPageSurfaceShellClassName,
  listPageRootClassName,
  ListPageCard,
  ListPageCardGrid,
  ListPageHeader,
  ListPageSearchField,
  ListViewModeToggle,
  SurfaceShell,
} from "@/shared/ui";

export function RolesPanel() {
  const t = useTranslations("Dashboard.roles");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const pathname = usePathname();
  const { search, listViewMode, setUrl, setListViewMode } = useListUrlState();

  const [roles, setRoles] = React.useState<Role[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<number | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const loadRoles = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchRolesList();
      setRoles(data);
    } catch {
      setLoadError(t("loadError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  React.useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const filteredRoles = React.useMemo(() => {
    if (!search?.trim()) return roles;
    const query = search.toLowerCase().trim();
    return roles.filter((r) => {
      const name = (r.role_name || r.name || "").toLowerCase();
      const desc = (r.description || "").toLowerCase();
      return name.includes(query) || desc.includes(query);
    });
  }, [roles, search]);

  const parentMap = React.useMemo(() => {
    const map = new Map<number, string>();
    roles.forEach((r) => {
      map.set(r.id, r.role_name || r.name || `Role #${r.id}`);
    });
    return map;
  }, [roles]);

  const handleView = React.useCallback(
    (id: number) => {
      router.push(`/settings/roles/${id}`);
    },
    [router],
  );

  const handleEdit = React.useCallback(
    (id: number) => {
      router.push(`/settings/roles/${id}/edit`);
    },
    [router],
  );

  const handleDeleteConfirm = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      await deleteRole(deletingId);
      toastSuccess(t("deletedToast"));
      setDeletingId(null);
      await loadRoles();
    } catch (err) {
      toastApiError(err, t("saveError"));
    } finally {
      setDeleting(false);
    }
  };

  const columns = React.useMemo(() => {
    const col = entityCol<Role>();
    return [
      col.primary("role_name", t("fields.roleName"), (row) => row.role_name || row.name || `Role #${row.id}`),
      col.text("parent_role", t("fields.parentRole"), (row) => {
        const parentObj = row.parent_role_details || row.parent_role_detail;
        if (parentObj?.role_name || parentObj?.name) {
          return parentObj.role_name || parentObj.name || "—";
        }
        if (!row.parent_role) return "—";
        return parentMap.get(row.parent_role) || `Role #${row.parent_role}`;
      }),
      col.custom("shared_data_with_peers", t("fields.sharedDataWithPeers"), (row) =>
        row.shared_data_with_peers ? (
          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            Yes
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
            No
          </span>
        ),
      ),
      col.text("description", t("fields.description"), (row) => row.description?.trim() || "—"),
      col.custom(
        "actions",
        "",
        (row) => (
          <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              title={t("edit")}
              aria-label={t("edit")}
              onClick={(e) => {
                e.stopPropagation();
                handleEdit(row.id);
              }}
              className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              title="Delete"
              aria-label="Delete"
              onClick={(e) => {
                e.stopPropagation();
                setDeletingId(row.id);
              }}
              className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-300"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ),
        { headerClassName: "w-24 text-right", cellClassName: "w-24 text-right" },
      ),
    ];
  }, [handleEdit, parentMap, t]);

  return (
    <div className={listPageRootClassName()}>
      <ListPageHeader
        title={t("title")}
        description={t("subtitle")}
        showViewToggle={false}
      />

      <SurfaceShell className={listPageSurfaceShellClassName(false)}>
        {/* Toolbar: Search on left, Add button + view toggle on right */}
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800/80">
          <ListPageSearchField
            value={search}
            onCommit={(q) => setUrl({ search: q.trim() || null, page: null }, { replace: true })}
          />

          <div className="flex shrink-0 items-center gap-2">
            <AddButton onClick={() => router.push("/settings/roles/create")}>
              {t("add")}
            </AddButton>

            <ListViewModeToggle
              viewMode={listViewMode}
              onViewModeChange={setListViewMode}
              tableViewLabel={tList("cardView")}
              listViewLabel={tList("tableView")}
            />
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-4">
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : loadError ? (
          <DashboardLoadErrorState message={loadError} onRetry={() => void loadRoles()} />
        ) : filteredRoles.length === 0 ? (
          <DashboardEmptyState
            iconName="roles"
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              <AddButton onClick={() => router.push("/settings/roles/create")}>
                {t("add")}
              </AddButton>
            }
          />
        ) : listViewMode === "list" ? (
          <div className="p-4 sm:p-6">
            <ListPageCardGrid>
              {filteredRoles.map((row) => (
                <ListPageCard
                  key={row.id}
                  dataListRowId={row.id}
                  title={row.role_name || row.name || `Role #${row.id}`}
                  subtitle={(() => {
                    const parentObj = row.parent_role_details || row.parent_role_detail;
                    const parentName = parentObj?.role_name || parentObj?.name || (row.parent_role ? parentMap.get(row.parent_role) || `Role #${row.parent_role}` : undefined);
                    return parentName ? `${t("fields.parentRole")}: ${parentName}` : undefined;
                  })()}
                  description={row.description || "—"}
                  meta={
                    row.shared_data_with_peers ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        Shared with peers
                      </span>
                    ) : undefined
                  }
          onCardClick={() => handleView(row.id)}
                  menu={
                    <DataTableRowActionsMenu
                      menuAriaLabel={t("fields.roleName")}
                      items={[
                        {
                          id: "edit",
                          label: t("edit"),
                          icon: Pencil,
                          onSelect: () => handleEdit(row.id),
                        },
                        {
                          id: "delete",
                          label: "Delete",
                          tone: "danger",
                          icon: Trash2,
                          onSelect: () => setDeletingId(row.id),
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
            columns={columns}
            rows={filteredRoles}
            onRowClick={(r) => handleView(r.id)}
          />
        )}
      </SurfaceShell>

      <ConfirmDialog
        open={deletingId != null}
        onClose={() => setDeletingId(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete Role"
        body="Are you sure you want to delete this role? This action cannot be undone."
        confirmLabel="Delete"
        cancelLabel="Cancel"
        confirmVariant="danger"
        isBusy={deleting}
      />
    </div>
  );
}
