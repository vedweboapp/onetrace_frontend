"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { Plus, Edit2, Trash2, LayoutList, Send } from "lucide-react";
import {
  AppButton,
  DashboardEmptyState,
  DashboardLoadErrorState,
  DataTablePaginationBar,
  ListPageSearchField,
} from "@/shared/ui";
import { AppTabs, type AppTabItem } from "@/shared/ui/app-tabs";
import { DataTableRowActionsMenu } from "@/shared/ui/data-table-row-actions-menu";
import { useListUrlState } from "@/shared/hooks/use-list-url-state";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { routes } from "@/shared/config/routes";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { getKiosksList, deleteKiosk, patchKiosk } from "../api/kiosk.api";
import type { KioskListItem } from "../types/kiosk.types";

function userLabel(user: KioskListItem["created_by"]): string {
  if (!user) return "—";
  return user.username?.trim() || user.email?.trim() || `#${user.id}`;
}

function questionCount(row: KioskListItem): number {
  if (!row.questions) return 0;
  return Array.isArray(row.questions)
    ? row.questions.filter((q: any) => q.is_deleted !== true).length
    : 0;
}

type KioskTabId = "published" | "drafts";

const KIOSK_TABS: readonly AppTabItem[] = [
  { id: "published", label: "Published" },
  { id: "drafts", label: "Drafts" },
];

export const KioskList = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dateFmt = useDashboardDateFormat();

  const tabParam = searchParams.get("tab");
  const activeTab: KioskTabId = tabParam === "drafts" ? "drafts" : "published";

  const { page, pageSize, search, setUrl, setPage, setPageSize } =
    useListUrlState({ defaultPageSize: 20 });
  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  const [items, setItems] = useState<KioskListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | number | null>(null);
  const [pagination, setPagination] = useState({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
  });
  const pageRange = getListPageRange({
    current_page: pagination.current_page,
    page_size: pageSize,
    total_records: pagination.total_records,
  });

  const loadKiosks = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await getKiosksList({
        search: search || undefined,
        page,
        page_size: pageSize,
        is_published: activeTab === "published",
      });
      setItems(res.results || []);
      setPagination({
        total_records: res.total_records || (res.results ? res.results.length : 0),
        total_pages: res.total_pages || 1,
        current_page: res.current_page || 1,
        page_size: res.page_size || pageSize,
      });
    } catch (err: any) {
      setItems([]);
      setLoadError(err?.response?.data?.detail || err?.message || "Failed to load kiosks");
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, activeTab]);

  useEffect(() => {
    loadKiosks();
  }, [loadKiosks]);

  const commitSearch = useCallback(
    (q: string | null) => {
      setUrl({ search: q?.trim() || null, page: null }, { replace: true });
    },
    [setUrl]
  );

  const handleDelete = async (id: string | number) => {
    try {
      await deleteKiosk(id);
      toastSuccess("Kiosk deleted successfully");
      loadKiosks();
    } catch (err) {
      toastApiError(err);
    }
  };

  const handlePublish = async (id: string | number) => {
    setPublishingId(id);
    try {
      await patchKiosk(id, { is_published: true });
      setItems((prev) => prev.filter((item) => item.id !== id));
      toastSuccess("Kiosk published successfully");
    } catch (err) {
      toastApiError(err, "Failed to publish kiosk");
    } finally {
      setPublishingId(null);
    }
  };

  const handleCreate = () => {
    router.push(
      `${routes.dashboard.settingsKiosks}/create?kiosk_mode=create` as Parameters<
        typeof router.push
      >[0],
    );
  };

  const handleEdit = (id: string | number) => {
    router.push(
      `${routes.dashboard.settingsKiosks}/${id}?kiosk_mode=edit` as Parameters<
        typeof router.push
      >[0],
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-white px-4 pt-4 pb-6 lg:px-5 dark:bg-slate-950">
      {/* Header bar with Search and Create Button */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full max-w-sm">
          <ListPageSearchField
            value={search || ""}
            onCommit={commitSearch}
          />
        </div>

        <div className="flex items-center gap-2">
          <AppButton
            variant="primary"
            onClick={handleCreate}
            className="flex items-center gap-1.5 font-semibold"
          >
            <Plus className="size-4" />
            Create new kiosk
          </AppButton>
        </div>
      </div>

      {/* Published / Drafts Tabs */}
      <div className="mb-4 flex shrink-0 items-center justify-between gap-3">
        <AppTabs
          tabs={KIOSK_TABS}
          value={activeTab}
          onValueChange={(id) => {
            setUrl({
              tab: id === "published" ? null : id,
              page: null,
            });
          }}
          ariaLabel="Kiosk status tabs"
          panelIdPrefix="kiosk-status"
        />
      </div>

      {/* Main Table Shell */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <div className="flex flex-1 items-center justify-center gap-2 py-16 text-slate-400">
            <div className="size-4 animate-spin rounded-full border-2 border-[color:var(--dash-accent,#0f766e)] border-t-transparent" />
            <span>Loading kiosks...</span>
          </div>
        ) : loadError ? (
          <DashboardLoadErrorState message={loadError} onRetry={() => void loadKiosks()} />
        ) : items.length === 0 ? (
          <DashboardEmptyState
            iconName="kioskForms"
            title={activeTab === "drafts" ? "No draft kiosks found" : "No published kiosks found"}
            description={
              activeTab === "drafts"
                ? "Kiosks saved as drafts will appear here."
                : "Get started by creating and publishing your first interactive kiosk flow."
            }
            action={
              <AppButton
                variant="primary"
                onClick={handleCreate}
                className="flex items-center gap-1.5 font-semibold"
              >
                <Plus className="size-4" />
                Create new kiosk
              </AppButton>
            }
            fill
          />
        ) : (
          <>
            <div className="flex-1 overflow-auto custom-scrollbar">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                  <tr>
                    <th className="py-3.5 pl-6 pr-4">Kiosk Name</th>
                    <th className="px-4 py-3.5">API Name</th>
                    <th className="px-4 py-3.5">Questions</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Created</th>
                    <th className="w-28 py-3.5 pl-4 pr-6 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((row) => {
                    const qCount = questionCount(row);
                    const isPublished = Boolean(row.is_published);
                    return (
                      <tr
                        key={row.id}
                        onClick={() => handleEdit(row.id)}
                        className="group cursor-pointer transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                      >
                        {/* Name */}
                        <td className="py-4 pl-6 pr-4">
                          <div className="flex items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--dash-accent,#0f766e)]/10 text-[color:var(--dash-accent,#0f766e)]">
                              <LayoutList className="size-4" />
                            </div>
                            <div>
                              <p className="font-semibold leading-tight text-[color:var(--dash-accent)] hover:underline">
                                {row.name}
                              </p>
                              {row.description && (
                                <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-slate-400">
                                  {row.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* API Name */}
                        <td className="px-4 py-4">
                          <code className="rounded bg-slate-100 px-2 py-1 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {row.api_name || "—"}
                          </code>
                        </td>

                        {/* Questions count */}
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {qCount} {qCount === 1 ? "question" : "questions"}
                          </span>
                        </td>

                        {/* Status */}
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isPublished
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                                : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full ${
                                isPublished ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            {isPublished ? "Published" : "Draft"}
                          </span>
                        </td>

                        {/* Created */}
                        <td className="px-4 py-4 text-xs text-slate-600 dark:text-slate-400">
                          <div>
                            {row.created_at
                              ? dateFmt.format(new Date(row.created_at))
                              : "—"}
                          </div>
                          {userLabel(row.created_by) !== "—" ? (
                            <div className="text-[11px] text-slate-400">
                              {userLabel(row.created_by)}
                            </div>
                          ) : null}
                        </td>

                        {/* Actions */}
                        <td
                          className="w-28 py-4 pl-4 pr-6 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                            {activeTab === "drafts" ? (
                              <button
                                type="button"
                                disabled={publishingId === row.id}
                                onClick={() => void handlePublish(row.id)}
                                title="Publish"
                                aria-label="Publish"
                                className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-[color:var(--dash-accent)] disabled:opacity-50 dark:hover:bg-slate-800"
                              >
                                <Send className="size-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleEdit(row.id)}
                              title="Edit Kiosk"
                              aria-label="Edit Kiosk"
                              className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                            >
                              <Edit2 className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(row.id)}
                              title="Delete"
                              aria-label="Delete"
                              className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-800">
              <DataTablePaginationBar
                pagination={pagination}
                summary={`${pageRange.start}-${pageRange.end} of ${pagination.total_records}`}
                prevLabel="Previous"
                nextLabel="Next"
                onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
                onNext={() => setPage(pagination.current_page + 1)}
                onPageSelect={(p) => setPage(p)}
                pageSizeControl={{
                  listLabel: "Rows per page",
                  value: pageSize,
                  options: pageSizeOptions,
                  onChange: setPageSize,
                  disabled: loading,
                }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default KioskList;
