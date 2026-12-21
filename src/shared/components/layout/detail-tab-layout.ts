import { cn } from "@/core/utils/http.util";

/** Shared Zoho-compact layout tokens for entity detail tab panels. */

export const detailTabSectionClassName =
  "min-w-0 divide-y divide-slate-100 dark:divide-slate-800";

export const detailTabTitleClassName = "px-4 py-2.5 sm:px-6";

export const detailTabFilterBarClassName = cn(
  "flex min-w-0 flex-col gap-2 px-4 py-2.5",
  "sm:flex-row sm:flex-wrap sm:items-center sm:px-6",
);

/** Compact toolbar above detail list tables (Add contact, etc.). */
export const detailTabToolbarClassName = cn(
  "detail-tab-toolbar flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-white px-0 py-2 dark:border-slate-800 dark:bg-slate-950",
);

export const detailTabBodyClassName = "px-4 py-3 sm:px-6 sm:py-4";

/**
 * Table + pagination body for detail list tabs — edge-to-edge table,
 * natural height so pagination sits directly under rows (no empty gap).
 */
export const detailTabTableBodyClassName = cn(
  "flex w-full flex-col",
  // Collapse nested EntityDataTable / DataTableScroll flex growth
  "[&>*:first-child]:flex-none [&>*:first-child]:min-h-0",
  "[&>*:first-child_.overflow-auto]:flex-none",
);

/** Bordered SaaS frame for detail list tabs (History, Contacts, Sites…). */
export const detailTabScrollFrameClassName = cn(
  // Capped viewport height so long tables scroll inside the frame (not the page);
  // short tables shrink to their rows (no empty white box under the last row).
  "detail-tab-frame mt-3 mb-4 flex max-h-[calc(100dvh-10.5rem)] w-full min-w-0 flex-col overflow-hidden",
  "rounded-lg border border-slate-200/80 bg-white shadow-none",
  "dark:border-slate-800 dark:bg-slate-950",
);

/** Framed tab while empty / loading / error — fixed height so the state stays centered. */
export const detailTabScrollFrameFillClassName = "h-[min(36rem,calc(100dvh-14.5rem))]";

/**
 * Table scrolls inside the frame; pagination stays pinned under the table.
 */
export const detailTabScrollTableBodyClassName = cn(
  "flex min-h-0 w-full flex-1 flex-col overflow-hidden",
  "[&>*:first-child]:min-h-0 [&>*:first-child]:flex-1",
  "[&>*:last-child]:shrink-0 [&>*:last-child]:border-t [&>*:last-child]:border-slate-100",
  "dark:[&>*:last-child]:border-slate-800",
);

export const detailTabEmptyClassName =
  "px-4 py-8 text-center text-sm text-slate-600 dark:text-slate-400 sm:px-6";

export const detailTabErrorClassName =
  "px-4 py-8 text-center text-sm text-red-600 dark:text-red-400 sm:px-6";

/**
 * Entity detail page — natural height only.
 * Outer dashboard `overflow-y-auto` is the single scrollbar (same as client/site detail).
 * Do not add min-h / flex-1 / overflow here or the white card nests a second scroll.
 */
export const entityDetailPageClassName = cn("w-full min-w-0 shrink-0");

/** White record shell — grows with content; no nested overflow scroll. */
export const entityDetailSurfaceClassName = cn("mt-0 w-full min-w-0 overflow-visible");

export const entityDetailSurfaceInnerClassName = "min-w-0 w-full";

/** Tab panel wrapper inside the record shell (overview / form-style content). */
export const entityDetailTabPanelClassName = "min-w-0 w-full";

/**
 * List-style detail tabs / empty shells — grow with the parent flex column
 * when that parent already fills the viewport (list pages, Home WIP).
 */
export const detailTabFillViewportClassName = cn(
  "flex min-h-0 w-full flex-1 flex-col",
  "min-h-[12rem] sm:min-h-[16rem]",
);

/**
 * Detail-tab empty / loading / error when the entity detail page is
 * content-height (not a flex fill page).
 * Tall enough to fill typical remaining viewport under header + tabs,
 * without forcing a second nested scrollbar.
 */
export const detailTabStandaloneFillClassName = cn("flex w-full flex-col justify-center py-6 sm:py-8");

/** Centered empty / loading / error content inside a fill tab or list shell. */
export const detailTabFillStateClassName = cn(
  "flex h-full w-full min-h-0 flex-1 flex-col items-center justify-center",
  "px-6 py-6 text-center sm:px-10 sm:py-8",
);
