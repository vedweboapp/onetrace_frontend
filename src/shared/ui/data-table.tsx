import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/core/utils/http.util";

/** Outer scroll boundary for responsive tables (single scroll region inside list shell). */
export function DataTableScroll({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain",
        "rounded-none [scrollbar-gutter:stable]",
        className,
      )}
      {...props}
    />
  );
}

export type DataTableProps = ComponentPropsWithoutRef<"table"> & {
  /** When true, long text wraps; otherwise cells truncate (clip). */
  textWrap?: boolean;
};

/** Full-width data table: light sticky header, horizontal row dividers only. */
export function DataTable({ className, textWrap, ...props }: DataTableProps) {
  return (
    <table
      data-text-mode={textWrap ? "wrap" : "clip"}
      className={cn(
        // Always `table-auto` so columns size to content instead of squeezing/clipping
        // text under `table-fixed` when many columns share a narrow viewport.
        "w-full min-w-max border-collapse table-auto text-left text-sm",
        className,
      )}
      {...props}
    />
  );
}

/** Sticky header bar with solid column background. */
export function DataTableHead({ className, ...props }: ComponentPropsWithoutRef<"thead">) {
  return (
    <thead
      className={cn(
        "data-table-head sticky top-0 z-20 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500",
        "dark:text-slate-400",
        // Paint each th so sticky headers stay solid edge-to-edge (incl. empty actions col).
        "[&>tr>th]:bg-slate-50 [&>tr>th]:shadow-[inset_0_-1px_0_rgb(226_232_240)]",
        "dark:[&>tr>th]:bg-slate-900 dark:[&>tr>th]:shadow-[inset_0_-1px_0_rgb(30_41_59)]",
        className,
      )}
      {...props}
    />
  );
}

export function DataTableBody({ className, ...props }: ComponentPropsWithoutRef<"tbody">) {
  return (
    <tbody
      className={cn(
        "divide-y divide-slate-100 bg-white dark:divide-slate-800/80 dark:bg-slate-950",
        className,
      )}
      {...props}
    />
  );
}

export type DataTableRowProps = ComponentPropsWithoutRef<"tr"> & {
  clickable?: boolean;
};

export function DataTableRow({
  clickable,
  className,
  onClick,
  onKeyDown,
  ...props
}: DataTableRowProps) {
  return (
    <tr
      className={cn(
        "group bg-white transition-colors hover:bg-slate-50/70 dark:bg-slate-950 dark:hover:bg-slate-900/60",
        clickable && "cursor-pointer",
        className,
      )}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (clickable && onClick && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          (e.currentTarget as HTMLTableRowElement).click();
        }
      }}
      {...props}
    />
  );
}

const selectionColumnClassName = "w-12 min-w-12 max-w-12 pl-4 lg:pl-5 pr-2 py-3 align-middle";

function SelectionColumnContent({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-start">{children}</div>;
}

export type DataTableThProps = ComponentPropsWithoutRef<"th">;

export function DataTableTh({
  narrow,
  compact,
  className,
  children,
  ...props
}: DataTableThProps & { narrow?: boolean; compact?: boolean }) {
  return (
    <th
      className={cn(
        compact
          ? selectionColumnClassName
          : narrow
            ? "w-11 px-2 py-2.5 align-middle first:pl-4 lg:first:pl-5"
            : "whitespace-nowrap px-3 py-2.5 align-middle sm:px-4 first:pl-4 lg:first:pl-5",
        className,
      )}
      {...props}
    >
      {compact ? <SelectionColumnContent>{children}</SelectionColumnContent> : children}
    </th>
  );
}

export type DataTableTdProps = ComponentPropsWithoutRef<"td">;

export function DataTableTd({
  narrow,
  compact,
  className,
  children,
  ...props
}: DataTableTdProps & { narrow?: boolean; compact?: boolean }) {
  return (
    <td
      className={cn(
        compact
          ? selectionColumnClassName
          : narrow
            ? "w-11 px-2 py-3 align-middle first:pl-4 lg:first:pl-5"
            : "px-3 py-3 align-middle text-[13px] text-slate-700 dark:text-slate-300 sm:px-4 first:pl-4 lg:first:pl-5",
        className,
      )}
      {...props}
    >
      {compact ? <SelectionColumnContent>{children}</SelectionColumnContent> : children}
    </td>
  );
}

/** Empty-state row spanning all columns (`colSpan`) */
export function DataTableEmptyRow({
  message,
  colSpan,
}: {
  message: ReactNode;
  colSpan: number;
}) {
  return (
    <tr>
      <td colSpan={colSpan}>
        <p className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">{message}</p>
      </td>
    </tr>
  );
}
