"use client";

import { useContext, type ReactNode } from "react";
import { cn } from "@/core/utils/http.util";
import {
  RelatedSectionHeaderActions,
  RelatedSectionHeaderContext,
} from "@/shared/components/entity/related-list-slots";
import { DashboardLoadErrorState } from "@/shared/ui/dashboard-load-error-state";
import {
  detailTabToolbarClassName,
  detailTabScrollFrameClassName,
  detailTabScrollTableBodyClassName,
  detailTabStandaloneFillClassName,
  detailTabTableBodyClassName,
} from "./detail-tab-layout";

type Props = {
  loading: boolean;
  loadError?: string | null;
  isEmpty: boolean;
  toolbar?: ReactNode;
  /**
   * Primary actions (Create…). Shown in the related-list card header when inside one;
   * otherwise as a right-aligned toolbar above the table.
   */
  actions?: ReactNode;
  /** Keep `actions` visible while empty (when the empty state has no action of its own). */
  alwaysShowActions?: boolean;
  loadingFallback: ReactNode;
  emptyFallback: ReactNode;
  errorFallback?: ReactNode;
  children: ReactNode;
  className?: string;
  /**
   * Bordered frame with internal table scroll (History / Contacts / Sites tabs).
   * Prefer this for detail list tabs so the page doesn’t stretch endlessly.
   */
  framed?: boolean;
};

/**
 * Detail list tab shell — toolbar + table body, or centered empty/loading/error.
 * `framed`: SaaS bordered panel with table scroll + pinned pagination.
 */
export function DetailTabListShell({
  loading,
  loadError,
  isEmpty,
  toolbar,
  actions,
  alwaysShowActions = false,
  loadingFallback,
  emptyFallback,
  errorFallback,
  children,
  className,
  framed = false,
}: Props) {
  const inRelatedSection = useContext(RelatedSectionHeaderContext) !== undefined;
  const showTable = !loadError && !loading && !isEmpty;
  const fillViewport = !showTable;
  const useFramedShell = framed && showTable;

  return (
    <div
      data-tab-shell=""
      className={cn(
        "flex min-w-0 w-full flex-col",
        useFramedShell
          ? cn(detailTabScrollFrameClassName, "[&>.detail-tab-toolbar]:px-4")
          : fillViewport
            ? detailTabStandaloneFillClassName
            : null,
        className,
      )}
    >
      {actions && (inRelatedSection || showTable || alwaysShowActions) ? (
        <RelatedSectionHeaderActions
          className={inRelatedSection ? "flex items-center gap-2" : cn(detailTabToolbarClassName, "justify-end")}
        >
          {actions}
        </RelatedSectionHeaderActions>
      ) : null}
      {toolbar}
      <div
        className={cn(
          "flex min-w-0 flex-col",
          (fillViewport || useFramedShell) && "min-h-0 flex-1",
        )}
      >
        {loadError ? (
          errorFallback ?? <DashboardLoadErrorState message={loadError} />
        ) : loading ? (
          loadingFallback
        ) : isEmpty ? (
          emptyFallback
        ) : (
          children
        )}
      </div>
    </div>
  );
}

/**
 * Edge-to-edge table + pagination for detail list tabs.
 * Place `EntityDataTable` then `DataTablePaginationBar` as children.
 * Pass `scrollable` with `framed` list shell + `EntityDataTable fillHeight`.
 */
export function DetailTabTableBody({
  children,
  className,
  scrollable = false,
}: {
  children: ReactNode;
  className?: string;
  scrollable?: boolean;
}) {
  return (
    <div
      className={cn(
        scrollable ? detailTabScrollTableBodyClassName : detailTabTableBodyClassName,
        className,
      )}
    >
      {children}
    </div>
  );
}
