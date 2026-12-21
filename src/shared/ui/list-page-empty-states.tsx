"use client";

import type { LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ListEmptyStateKind } from "@/shared/hooks/use-list-active-inactive-empty";
import { cn } from "@/core/utils/http.util";
import { AppButton } from "./app-button";
import { DashboardEmptyState, type DashboardEmptyStateIconName } from "./dashboard-empty-state";

export type ListPageOnboardingEmptyProps = {
  iconName?: DashboardEmptyStateIconName;
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
};

export type ListPageEmptyStatesProps = {
  emptyStateKind: ListEmptyStateKind;
  onboarding: ListPageOnboardingEmptyProps;
  onClearFilters: () => void;
  onSwitchToInactive?: () => void;
  compact?: boolean;
  /** Fill tab/detail pane height (detail list tabs). */
  fill?: boolean;
};

export function listPageSurfaceShellClassName(
  hideListChrome: boolean,
  opts?: { embedded?: boolean },
): string {
  return cn(
    "flex flex-col bg-white dark:bg-slate-950",
    opts?.embedded
      ? // Nested in a module frame: flush, no second border/radius.
        "w-full shrink-0 overflow-visible rounded-none border-0 shadow-none ring-0"
        : cn(
          // Fill remaining viewport: table body scrolls; pagination stays pinned at the foot.
          // Stay inside gutters — negative -mx + parent overflow-x-hidden clipped both table sides.
          "min-h-0 w-full min-w-0 flex-1 overflow-hidden rounded-none bg-white shadow-none ring-0 dark:bg-slate-950",
          hideListChrome
            ? "border border-dashed border-slate-200 dark:border-slate-800"
            : "border border-slate-200 dark:border-slate-800",
        ),
  );
}

/** Toolbar row above an embedded list table (search inside the module). */
export function listPageEmbeddedToolbarClassName(): string {
  return cn(
    "flex min-w-0 items-center gap-2 border-b border-slate-200 bg-slate-50/80 px-3 py-2.5",
    "dark:border-slate-800 dark:bg-slate-900/40",
  );
}

/** Root wrapper for list panels — fills the shell; only the table body scrolls. */
export function listPageRootClassName(opts?: { embedded?: boolean }): string {
  if (opts?.embedded) {
    // Do not use `dashboard-list-page` here — that disables outer dashboard scroll.
    // Avoid min-h-0 so flex parents cannot shrink this below content height.
    return "flex w-full shrink-0 flex-col gap-2 sm:gap-3";
  }
  return cn(
    // `dashboard-list-page` marks fill height for DashboardPageScrollHost
    // (no outer page scroll / no empty strip when the sidebar collapses).
    "dashboard-list-page flex min-h-0 min-w-0 w-full flex-1 flex-col gap-0 overflow-hidden",
  );
}

/** Scrollable card grid area inside list shells (pagination stays pinned below). */
export function listPageCardScrollClassName(): string {
  return "min-h-0 flex-1 overflow-y-auto p-5 sm:p-6 lg:p-8";
}

/** Scrollable pages (forms/details) — flush under chrome; parent pane scrolls. */
export function dashboardScrollablePageClassName(): string {
  return "w-full shrink-0 pb-12";
}

/**
 * One continuous page surface (no floating child card).
 * Width stays inside dashboard gutters so nothing is clipped by overflow-x-hidden.
 */
export function dashboardPageSurfaceClassName(): string {
  return "w-full min-w-0 overflow-visible rounded-none border-0 bg-transparent shadow-none ring-0";
}

/** Standard create/edit form body padding inside {@link dashboardPageSurfaceClassName}. */
export function dashboardFormBodyClassName(): string {
  return "w-full max-w-none space-y-6 px-0 py-5 sm:py-6";
}

/** Shared empty states for dashboard list panels and detail tabs. */
export function ListPageEmptyStates({
  emptyStateKind,
  onboarding,
  onClearFilters,
  onSwitchToInactive,
  compact = false,
  /** Prefer fill so empty states center in the remaining shell height. */
  fill = true,
}: ListPageEmptyStatesProps) {
  const tList = useTranslations("Dashboard.list");

  if (emptyStateKind === "none") return null;

  if (emptyStateKind === "onboarding") {
    return (
      <DashboardEmptyState
        iconName={onboarding.iconName}
        icon={onboarding.icon}
        title={onboarding.title}
        description={onboarding.description}
        action={onboarding.action}
        compact={compact || Boolean(onboarding.compact)}
        fill={compact || onboarding.compact ? false : fill}
      />
    );
  }

  if (emptyStateKind === "activeOnly" && onSwitchToInactive) {
    return (
      <DashboardEmptyState
        iconName="noResults"
        title={tList("noActiveResultsTitle")}
        description={tList("noActiveResultsDescription")}
        action={
          <AppButton type="button" variant="secondary" size="sm" onClick={onSwitchToInactive}>
            {tList("viewInactive")}
          </AppButton>
        }
        compact={compact}
        fill={compact ? false : fill}
      />
    );
  }

  return (
    <DashboardEmptyState
      iconName="noResults"
      title={tList("noResultsTitle")}
      description={tList("noResultsDescription")}
      action={
        <AppButton type="button" variant="secondary" size="sm" onClick={onClearFilters}>
          {tList("clearFilters")}
        </AppButton>
      }
      compact={compact}
      fill={compact ? false : fill}
    />
  );
}
