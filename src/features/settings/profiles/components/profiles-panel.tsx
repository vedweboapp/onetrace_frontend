"use client";

import * as React from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { deleteProfile, fetchProfilesList } from "@/features/settings/profiles/api/profile.api";
import type { Profile } from "@/features/settings/profiles/types/profile.types";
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

export function ProfilesPanel() {
  const t = useTranslations("Dashboard.profiles");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const { search, listViewMode, setUrl, setListViewMode } = useListUrlState();

  const [profiles, setProfiles] = React.useState<Profile[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [deletingId, setDeletingId] = React.useState<number | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const loadProfiles = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchProfilesList();
      setProfiles(data);
    } catch {
      setLoadError(t("loadError"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  React.useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  const filteredProfiles = React.useMemo(() => {
    if (!search?.trim()) return profiles;
    const query = search.toLowerCase().trim();
    return profiles.filter((p) => {
      const name = (p.profile_name || "").toLowerCase();
      const type = (p.profile_type || "").toLowerCase();
      const desc = (p.description || "").toLowerCase();
      return name.includes(query) || type.includes(query) || desc.includes(query);
    });
  }, [profiles, search]);

  const handleView = React.useCallback(
    (id: number) => {
      router.push(`/settings/profiles/${id}`);
    },
    [router],
  );

  const handleEdit = React.useCallback(
    (id: number) => {
      router.push(`/settings/profiles/${id}/edit`);
    },
    [router],
  );

  const handleDeleteConfirm = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      await deleteProfile(deletingId);
      toastSuccess(t("deletedToast"));
      setDeletingId(null);
      await loadProfiles();
    } catch (err) {
      toastApiError(err, t("saveError"));
    } finally {
      setDeleting(false);
    }
  };

  const columns = React.useMemo(() => {
    const col = entityCol<Profile>();
    return [
      col.primary("profile_name", t("fields.profileName"), (row) => row.profile_name || `Profile #${row.id}`),
      col.text("profile_type", t("fields.profileType"), (row) => row.profile_type?.trim() || "—"),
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
              title={t("delete")}
              aria-label={t("delete")}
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
  }, [handleEdit, t]);

  return (
    <div className={listPageRootClassName()}>
      <ListPageHeader
        title={t("title")}
        description={t("subtitle")}
        showViewToggle={false}
      />

      <SurfaceShell className={listPageSurfaceShellClassName(false)}>
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800/80">
          <ListPageSearchField
            value={search}
            onCommit={(q) => setUrl({ search: q.trim() || null, page: null }, { replace: true })}
          />

          <div className="flex shrink-0 items-center gap-2">
            <AddButton onClick={() => router.push("/settings/profiles/create")}>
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
          <DashboardLoadErrorState message={loadError} onRetry={() => void loadProfiles()} />
        ) : filteredProfiles.length === 0 ? (
          <DashboardEmptyState
            iconName="profiles"
            title={t("emptyTitle")}
            description={t("emptyDescription")}
            action={
              <AddButton onClick={() => router.push("/settings/profiles/create")}>
                {t("add")}
              </AddButton>
            }
          />
        ) : listViewMode === "list" ? (
          <div className="p-4 sm:p-6">
            <ListPageCardGrid>
              {filteredProfiles.map((row) => (
                <ListPageCard
                  key={row.id}
                  dataListRowId={row.id}
                  title={row.profile_name || `Profile #${row.id}`}
                  subtitle={row.profile_type || undefined}
                  description={row.description || "—"}
                  onCardClick={() => handleView(row.id)}
                  menu={
                    <DataTableRowActionsMenu
                      menuAriaLabel={t("fields.profileName")}
                      items={[
                        {
                          id: "edit",
                          label: t("edit"),
                          icon: Pencil,
                          onSelect: () => handleEdit(row.id),
                        },
                        {
                          id: "delete",
                          label: t("delete"),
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
            rows={filteredProfiles}
            onRowClick={(r) => handleView(r.id)}
          />
        )}
      </SurfaceShell>

      <ConfirmDialog
        open={deletingId != null}
        onClose={() => setDeletingId(null)}
        onConfirm={handleDeleteConfirm}
        title={t("deleteTitle")}
        body={t("deleteBody")}
        confirmLabel={t("delete")}
        cancelLabel={t("modal.cancel")}
        confirmVariant="danger"
        isBusy={deleting}
      />
    </div>
  );
}
