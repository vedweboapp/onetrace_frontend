"use client";

import * as React from "react";
import type { ReactNode } from "react";
import { Minus, Plus, X } from "lucide-react";
import { cn } from "@/core/utils/http.util";

/**
 * Tabular editor for line items (parts, labour, components, catalogue entries, job tasks).
 * Card with optional title/count header, grey column header, row dividers,
 * an add-row footer and a totals bar.
 */
export function LineItemsCard({
  title,
  count,
  headerRight,
  children,
  className,
}: {
  title?: ReactNode;
  count?: ReactNode;
  headerRight?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const showHeader = title != null || count != null || headerRight != null;
  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950",
        className,
      )}
    >
      {showHeader ? (
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          {title != null ? (
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-3">
            {count != null ? (
              <span className="text-xs text-slate-500 dark:text-slate-400">{count}</span>
            ) : null}
            {headerRight}
          </div>
        </div>
      ) : null}
      {children}
    </div>
  );
}

export type LineItemsColumn = {
  id: string;
  header: ReactNode;
  /** Tailwind width class for `<col>` (omit for the flexible column). */
  width?: string;
  align?: "left" | "right" | "center";
  required?: boolean;
};

function alignClass(align: LineItemsColumn["align"]) {
  if (align === "right" || align === "center") return "text-center";
  return "text-left";
}

const LineItemsFillerContext = React.createContext(false);

const FILLER_MAX_COLUMNS = 6;

export function LineItemsTable({
  columns,
  children,
  removable = true,
  actionsWidth = "w-11",
  minWidth = "min-w-[40rem]",
  className,
}: {
  columns: LineItemsColumn[];
  children: ReactNode;
  /** Reserve a trailing column for the × remove button. */
  removable?: boolean;
  actionsWidth?: string;
  minWidth?: string;
  className?: string;
}) {
  /* Few columns on wide screens: cap the flexible column and let a trailing filler take the rest. */
  const filler = columns.length <= FILLER_MAX_COLUMNS && columns.some((col) => !col.width);
  return (
    <LineItemsFillerContext.Provider value={filler}>
    <div className={cn("overflow-x-auto", className)}>
      <table className={cn("w-full table-fixed border-collapse text-sm", minWidth)}>
        <colgroup>
          {columns.map((col) => (
            <col key={col.id} className={col.width ?? (filler ? "xl:w-[26rem]" : undefined)} />
          ))}
          {removable ? <col className={actionsWidth} /> : null}
          {filler ? <col className="hidden xl:table-column" /> : null}
        </colgroup>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/70">
            {columns.map((col) => (
              <th
                key={col.id}
                scope="col"
                className={cn(
                  "whitespace-nowrap px-3 py-2.5 first:pl-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 dark:text-slate-400",
                  alignClass(col.align),
                )}
              >
                {col.header}
                {col.required ? <span className="ml-0.5 text-red-500">*</span> : null}
              </th>
            ))}
            {removable ? <th aria-hidden className="px-2 py-2.5" /> : null}
            {filler ? <th aria-hidden className="hidden xl:table-cell" /> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{children}</tbody>
      </table>
    </div>
    </LineItemsFillerContext.Provider>
  );
}

export function LineItemsRow({ children, className }: { children: ReactNode; className?: string }) {
  const filler = React.useContext(LineItemsFillerContext);
  return (
    <tr className={cn("bg-white align-middle dark:bg-slate-950", className)}>
      {children}
      {filler ? <td aria-hidden className="hidden xl:table-cell" /> : null}
    </tr>
  );
}

export function LineItemsCell({
  children,
  align,
  className,
  colSpan,
}: {
  children?: ReactNode;
  align?: LineItemsColumn["align"];
  className?: string;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      className={cn("px-3 py-2.5 first:pl-4 align-middle text-[13px] text-slate-700 dark:text-slate-200", alignClass(align), className)}
    >
      {children}
    </td>
  );
}

export function LineItemsRemoveCell({
  onRemove,
  disabled,
  label,
  before,
}: {
  onRemove?: () => void;
  disabled?: boolean;
  label: string;
  /** Extra icon actions rendered before × (e.g. duplicate). */
  before?: ReactNode;
}) {
  return (
    <td className="px-2 py-2.5 text-center align-middle">
      <div className="inline-flex items-center gap-0.5">
        {before}
        {onRemove ? (
          <button
            type="button"
            aria-label={label}
            title={label}
            disabled={disabled}
            onClick={onRemove}
            className="inline-flex size-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-40 dark:hover:bg-red-950/40"
          >
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </td>
  );
}

export function LineItemsIconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:pointer-events-none disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-200"
    >
      {children}
    </button>
  );
}

/** Footer row inside the card for an add picker or "+ Add row" button. */
export function LineItemsAddBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-2.5 dark:border-slate-800",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function LineItemsAddButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    >
      <Plus className="size-4" aria-hidden />
      {children}
    </button>
  );
}

export function LineItemsTotalBar({
  label,
  amount,
  className,
}: {
  label: ReactNode;
  amount: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-6 border-t border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/70",
        className,
      )}
    >
      <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
      <span className="min-w-[6rem] text-right text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">
        {amount}
      </span>
    </div>
  );
}

/** Compact − qty + control. */
export function QtyStepper({
  value,
  onChange,
  min = 1,
  disabled,
  ariaLabel,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = React.useState(String(value));

  React.useEffect(() => {
    setDraft(String(value));
  }, [value]);

  function commit(raw: string) {
    const n = Number.parseInt(raw, 10);
    if (!Number.isFinite(n) || n < min) {
      setDraft(String(value));
      return;
    }
    if (n !== value) onChange(n);
  }

  const btn =
    "inline-flex h-full w-7 shrink-0 items-center justify-center text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-40 dark:hover:bg-slate-800 dark:hover:text-slate-100";

  return (
    <div
      className={cn(
        "inline-flex h-8 w-[6.5rem] items-stretch overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950",
        disabled && "opacity-60",
      )}
    >
      <button
        type="button"
        className={btn}
        aria-label="−"
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        <Minus className="size-3.5" aria-hidden />
      </button>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        disabled={disabled}
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ""))}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        className="w-full min-w-0 border-x border-slate-200 bg-transparent text-center text-sm font-semibold tabular-nums text-slate-900 outline-none dark:border-slate-700 dark:text-slate-100"
      />
      <button
        type="button"
        className={btn}
        aria-label="+"
        disabled={disabled}
        onClick={() => onChange(value + 1)}
      >
        <Plus className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}
