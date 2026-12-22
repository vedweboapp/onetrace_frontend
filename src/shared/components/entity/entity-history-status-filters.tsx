"use client";

import { cn } from "@/core/utils/http.util";
import type { EntityHistoryStatusOption } from "./entity-history-types";

type Props = {
  options: EntityHistoryStatusOption[];
  value: string;
  onChange: (next: string) => void;
  allLabel: string;
  ariaLabel: string;
};

/** Compact status chips for History tab — All + status-wise filters. */
export function EntityHistoryStatusFilters({
  options,
  value,
  onChange,
  allLabel,
  ariaLabel,
}: Props) {
  const chips: EntityHistoryStatusOption[] = [{ value: "", label: allLabel }, ...options];

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap items-center gap-1.5"
    >
      {chips.map((chip) => {
        const active = value === chip.value;
        return (
          <button
            key={chip.value || "all"}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(chip.value)}
            className={cn(
              "inline-flex h-7 items-center rounded-full px-3 text-xs font-medium transition",
              active
                ? "bg-[color:var(--dash-accent,#0f172a)]/10 text-[color:var(--dash-accent,#0f172a)] ring-1 ring-[color:var(--dash-accent,#0f172a)]/30"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:text-slate-900 dark:bg-slate-950 dark:text-slate-300 dark:ring-slate-700 dark:hover:text-slate-50",
            )}
          >
            {chip.label}
          </button>
        );
      })}
    </div>
  );
}
