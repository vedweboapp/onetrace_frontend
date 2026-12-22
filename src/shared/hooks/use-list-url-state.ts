"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import {
  DEFAULT_LIST_PAGE_SIZE,
  type ListPageSizeChoice,
  normalizeListPageSize,
  parsePageSizeParam,
} from "@/shared/utils/list-page-size.util";

export type ListUrlUpdates = Record<string, string | null | undefined>;

export type SetListUrlOptions = {
  replace?: boolean;
};

/** `is_active` query: omit / empty = all; `true` / `false` = filter */
export function parseIsActiveParam(param: string | null): boolean | undefined {
  if (param === "true") return true;
  if (param === "false") return false;
  return undefined;
}

/**
 * True when search or explicit list filters are applied in the URL.
 * Used to show a “no results” state instead of the onboarding empty state.
 */
export function hasListActiveFilters(args: {
  search: string;
  isActiveParam?: string | null;
  groupParam?: string | null;
  clientParam?: string | null;
  vendorParam?: string | null;
  customerParam?: string | null;
  siteParam?: string | null;
  projectParam?: string | null;
  statusParam?: string | null;
  jobStatusParam?: string | null;
  assignedWorkerParam?: string | null;
  workerNameParam?: string | null;
  requestedDateParam?: string | null;
  projectTypeParam?: string | null;
  /** Quotations `quote_category` (or legacy category) URL param. */
  categoryParam?: string | null;
  quoteCategoryParam?: string | null;
  jobCategoryParam?: string | null;
  itemTypeParam?: string | null;
}): boolean {
  if (args.search.trim() !== "") return true;
  if (args.itemTypeParam != null && args.itemTypeParam.trim() !== "") return true;
  if (args.groupParam != null && args.groupParam.trim() !== "") return true;
  if (args.clientParam != null && args.clientParam.trim() !== "") return true;
  if (args.vendorParam != null && args.vendorParam.trim() !== "") return true;
  if (args.customerParam != null && args.customerParam.trim() !== "") return true;
  if (args.siteParam != null && args.siteParam.trim() !== "") return true;
  if (args.projectParam != null && args.projectParam.trim() !== "") return true;
  if (args.statusParam != null && args.statusParam.trim() !== "") return true;
  if (args.jobStatusParam != null && args.jobStatusParam.trim() !== "") return true;
  if (args.assignedWorkerParam != null && args.assignedWorkerParam.trim() !== "") return true;
  if (args.workerNameParam != null && args.workerNameParam.trim() !== "") return true;
  if (args.requestedDateParam != null && args.requestedDateParam.trim() !== "") return true;
  if (args.projectTypeParam != null && args.projectTypeParam.trim() !== "") return true;
  if (args.categoryParam != null && args.categoryParam.trim() !== "") return true;
  if (args.quoteCategoryParam != null && args.quoteCategoryParam.trim() !== "") return true;
  if (args.jobCategoryParam != null && args.jobCategoryParam.trim() !== "") return true;
  return false;
}

export function parseGroupIdParam(param: string | null): number | undefined {
  if (!param || !/^\d+$/.test(param)) return undefined;
  const n = Number.parseInt(param, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * Table (default) vs card grid vs map.
 * Non-default modes are stored in the URL: `?view=list` (cards) or `?view=map`.
 */
export type ListPageViewMode = "table" | "list" | "map";

export function parseListViewParam(param: string | null): ListPageViewMode {
  if (param === "list") return "list";
  if (param === "map") return "map";
  return "table";
}

export type UseListUrlStateOptions = {
  defaultPageSize?: ListPageSizeChoice;
  /**
   * `local` keeps page/search/view in React state (e.g. Materials lists embedded in a quote tab)
   * so the host route URL is not mutated.
   */
  mode?: "url" | "local";
};

export function useListUrlState(options: UseListUrlStateOptions = {}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const defaultPageSize = options.defaultPageSize ?? DEFAULT_LIST_PAGE_SIZE;
  const localMode = options.mode === "local";

  const [localPage, setLocalPage] = React.useState(1);
  const [localSearch, setLocalSearch] = React.useState("");
  const [localPageSize, setLocalPageSize] = React.useState<ListPageSizeChoice>(defaultPageSize);
  const [localViewMode, setLocalViewMode] = React.useState<ListPageViewMode>("table");

  const page = React.useMemo(() => {
    if (localMode) return localPage;
    const raw = searchParams.get("page");
    const n = raw ? Number.parseInt(raw, 10) : 1;
    return Number.isFinite(n) && n >= 1 ? n : 1;
  }, [localMode, localPage, searchParams]);

  const search = localMode ? localSearch : (searchParams.get("search") ?? "");
  const isActiveParam = localMode ? null : searchParams.get("is_active");
  const groupParam = localMode ? null : searchParams.get("group");
  const pageSize = React.useMemo(() => {
    if (localMode) return localPageSize;
    return parsePageSizeParam(searchParams.get("page_size"), defaultPageSize);
  }, [defaultPageSize, localMode, localPageSize, searchParams]);

  const listViewMode = React.useMemo(() => {
    if (localMode) return localViewMode;
    return parseListViewParam(searchParams.get("view"));
  }, [localMode, localViewMode, searchParams]);

  const setUrl = React.useCallback(
    (updates: ListUrlUpdates, opts?: SetListUrlOptions) => {
      if (localMode) {
        if ("page" in updates) {
          const raw = updates.page;
          if (raw == null || raw === "") setLocalPage(1);
          else {
            const n = Number.parseInt(String(raw), 10);
            setLocalPage(Number.isFinite(n) && n >= 1 ? n : 1);
          }
        }
        if ("search" in updates) {
          setLocalSearch(updates.search ?? "");
        }
        if ("page_size" in updates) {
          const raw = updates.page_size;
          if (raw == null || raw === "") setLocalPageSize(defaultPageSize);
          else setLocalPageSize(normalizeListPageSize(Number(raw), defaultPageSize));
        }
        if ("view" in updates) {
          setLocalViewMode(parseListViewParam(updates.view ?? null));
        }
        return;
      }

      const p = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === undefined || value === "") {
          p.delete(key);
        } else {
          p.set(key, value);
        }
      }
      if (p.get("page") === "1") {
        p.delete("page");
      }
      if (p.get("page_size") === String(defaultPageSize)) {
        p.delete("page_size");
      }
      const view = p.get("view");
      if (view && view !== "list" && view !== "map") {
        p.delete("view");
      }
      const qs = p.toString();
      const href = qs.length > 0 ? `${pathname}?${qs}` : pathname;
      if (opts?.replace) {
        router.replace(href);
      } else {
        router.push(href);
      }
    },
    [defaultPageSize, localMode, pathname, router, searchParams],
  );

  const setPage = React.useCallback(
    (next: number) => {
      const safe = Number.isFinite(next) && next >= 1 ? next : 1;
      if (localMode) {
        setLocalPage(safe);
        return;
      }
      setUrl({ page: safe <= 1 ? null : String(safe) });
    },
    [localMode, setUrl],
  );

  const setPageSize = React.useCallback(
    (next: number) => {
      const size = normalizeListPageSize(next, defaultPageSize);
      if (localMode) {
        setLocalPageSize(size);
        setLocalPage(1);
        return;
      }
      setUrl(
        {
          page_size: size === defaultPageSize ? null : String(size),
          page: null,
        },
        { replace: true },
      );
    },
    [defaultPageSize, localMode, setUrl],
  );

  const setListViewMode = React.useCallback(
    (mode: ListPageViewMode) => {
      if (localMode) {
        setLocalViewMode(mode);
        setLocalPage(1);
        return;
      }
      setUrl(
        { view: mode === "table" ? null : mode, page: null },
        { replace: true },
      );
    },
    [localMode, setUrl],
  );

  return {
    page,
    pageSize,
    listViewMode,
    search,
    isActiveParam,
    groupParam,
    setUrl,
    setPage,
    setPageSize,
    setListViewMode,
    pathname,
  };
}
