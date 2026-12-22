"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Plus, X } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import type { CheckmarkSelectOption } from "./checkmark-select";

const DROPDOWN_GAP = 4;
const DROPDOWN_MIN_SPACE = 120;
const DROPDOWN_PREFERRED_MAX = 320;

type DropdownPlacement = {
  top: number;
  left: number;
  width: number;
  transform: string;
  maxHeight: number;
  openUp: boolean;
};

function measureDropdownPlacement(
  anchor: HTMLElement,
  side: "top" | "bottom" | "auto" = "auto",
): DropdownPlacement {
  const r = anchor.getBoundingClientRect();
  const vh = window.innerHeight;
  const spaceBelow = vh - r.bottom - DROPDOWN_GAP;
  const spaceAbove = r.top - DROPDOWN_GAP;

  let openUp = false;
  if (side === "top") openUp = true;
  else if (side === "bottom") openUp = false;
  else openUp = spaceBelow < DROPDOWN_MIN_SPACE && spaceAbove > spaceBelow;

  const maxHeight = Math.max(
    DROPDOWN_MIN_SPACE,
    Math.min(DROPDOWN_PREFERRED_MAX, (openUp ? spaceAbove : spaceBelow) - 8),
  );

  if (openUp) {
    return {
      top: r.top - DROPDOWN_GAP,
      left: r.left,
      width: r.width,
      transform: "translateY(-100%)",
      maxHeight,
      openUp: true,
    };
  }

  return {
    top: r.bottom + DROPDOWN_GAP,
    left: r.left,
    width: r.width,
    transform: "none",
    maxHeight,
    openUp: false,
  };
}

type Props = {
  // Existing props...
  // ...
  // Optional external search handler to control the query value externally.
  onSearchChange?: (next: string) => void;
  // Existing props continuation

  id?: string;
  options: CheckmarkSelectOption[];
  values: string[];
  onChange: (next: string[]) => void;
  onBlur?: () => void;
  listLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  portaled?: boolean;
  /** Opening direction; `"auto"` flips based on viewport space. */
  side?: "top" | "bottom" | "auto";
  onAdd?: () => void;
  addAriaLabel?: string;
  addLabel?: string;
  /** Labels for selected values missing from `options` (e.g. after async reload). */
  fallbackLabels?: Record<string, string>;
  /** Close the panel after the user checks an option (adds a value). */
  closeOnSelect?: boolean;
};

export function MultiCheckSelect({
  id,
  options,
  values,
  onChange,
  onBlur,
  listLabel = "Options",
  placeholder = "Select...",
  disabled,
  invalid,
  className,
  searchable = true,
  searchPlaceholder = "Search...",
  portaled = true,
  side = "auto",
  onAdd,
  addAriaLabel,
  addLabel,
  fallbackLabels,
  closeOnSelect = false,
  onSearchChange,
}: Props) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = React.useState<DropdownPlacement>({
    top: 0,
    left: 0,
    width: 0,
    transform: "none",
    maxHeight: DROPDOWN_PREFERRED_MAX,
    openUp: false,
  });

  const selectedMap = React.useMemo(() => new Set(values), [values]);
  const resolvedOptions = React.useMemo(() => {
    const byValue = new Map(options.map((opt) => [opt.value, opt]));
    for (const raw of values) {
      const id = raw.trim();
      if (!id || byValue.has(id)) continue;
      const label = fallbackLabels?.[id]?.trim() || `#${id}`;
      byValue.set(id, { value: id, label });
    }
    return Array.from(byValue.values());
  }, [options, values, fallbackLabels]);
  const selectedOptions = React.useMemo(
    () =>
      values
        .map((raw) => {
          const id = raw.trim();
          if (!id) return null;
          const fromList = resolvedOptions.find((o) => o.value === id) ?? options.find((o) => o.value === id);
          if (fromList) return fromList;
          const fb = fallbackLabels?.[id]?.trim();
          if (fb) return { value: id, label: fb };
          return { value: id, label: `#${id}` };
        })
        .filter((o): o is { value: string; label: string } => o != null),
    [values, resolvedOptions, options, fallbackLabels],
  );
  const filteredOptions = React.useMemo(() => {
    const labelMatches = (label: string | null | undefined, q: string) =>
      String(label ?? "").toLowerCase().includes(q);
    if (onSearchChange && query.trim()) {
      const q = query.trim().toLowerCase();
      return options.filter((o) => labelMatches(o.label, q));
    }
    if (onSearchChange) return resolvedOptions;
    const q = query.trim().toLowerCase();
    if (!q) return resolvedOptions;
    return resolvedOptions.filter((o) => labelMatches(o.label, q));
  }, [resolvedOptions, options, query, onSearchChange]);

  const updatePlacement = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el || !open || !portaled) return;
    setPlacement(measureDropdownPlacement(el, side));
  }, [open, portaled, side]);

  React.useLayoutEffect(() => {
    updatePlacement();
    if (!open || !portaled) return;
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    return () => {
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
    };
  }, [open, portaled, updatePlacement]);

  React.useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    // Defer so the opening click does not immediately close the panel.
    const timerId = window.setTimeout(() => {
      document.addEventListener("click", handler);
    }, 0);
    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener("click", handler);
    };
  }, [open]);

  React.useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  React.useEffect(() => {
    if (open) {
      onSearchChange?.(query);
    }
  }, [query, open, onSearchChange]);

  function toggleOne(value: string) {
    const isAdding = !selectedMap.has(value);
    if (isAdding) onChange([...values, value]);
    else onChange(values.filter((v) => v !== value));
    if (closeOnSelect && isAdding) setOpen(false);
  }

  const showAdd = Boolean(onAdd);
  const canOpen = !disabled || showAdd;

  const triggerClass = cn(
    "field-control field-control--grow flex min-h-[var(--form-control-height,2.5rem)] w-full min-w-0 items-start rounded-md border border-slate-200 bg-white px-3 py-2 text-left text-slate-900 outline-none transition shadow-none",
    "text-[length:var(--dash-body-size,0.875rem)]",
    "hover:border-[color:var(--dash-accent,#111111)] hover:bg-slate-50",
    "focus-visible:border-[color:var(--dash-accent,#111111)] focus-visible:ring-2 focus-visible:ring-[color:var(--dash-accent,#111111)]/20",
    "dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:bg-slate-800/90",
    !canOpen && "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/80",
    invalid && "border-red-500 focus-visible:border-red-500 focus-visible:ring-red-500/20 dark:border-red-500",
  );

  const panelMaxHeight = open ? placement.maxHeight : DROPDOWN_PREFERRED_MAX;

  const panel = (
    <div
      ref={panelRef}
      data-ot-checkmark-portal=""
      className={cn(
        "z-[10000001] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ring-1 ring-black/5 dark:border-slate-700 dark:bg-slate-900 dark:ring-white/10",
        !portaled && "absolute left-0 top-full z-10 mt-1 w-full",
      )}
      style={
        portaled
          ? {
              position: "fixed",
              top: placement.top,
              left: placement.left,
              width: Math.max(placement.width, 280),
              transform: placement.transform,
              maxHeight: panelMaxHeight,
            }
          : { maxHeight: panelMaxHeight }
      }
    >
      {searchable ? (
        <div className="border-b border-slate-100 p-2 dark:border-slate-800">
          <input
            value={query}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              if (onSearchChange) onSearchChange(val);
            }}
            placeholder={searchPlaceholder}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm outline-none focus-visible:border-[color:var(--dash-accent,#111111)] focus-visible:ring-2 focus-visible:ring-[color:var(--dash-accent,#111111)]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      ) : null}
      <ul role="listbox" aria-label={listLabel} className="min-h-0 flex-1 overflow-auto py-1">
        {filteredOptions.map((opt) => {
          const checked = selectedMap.has(opt.value);
          return (
            <li key={opt.value || "__empty__"} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={checked}
                disabled={disabled}
                onClick={() => !disabled && toggleOne(opt.value)}
                className={cn(
                  "flex w-full items-center px-3 py-2.5 text-left text-sm transition",
                  checked
                    ? "bg-slate-50 font-semibold text-[color:var(--dash-accent,#111111)] dark:bg-slate-800/80"
                    : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800",
                  disabled && "pointer-events-none opacity-50",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{opt.label}</span>
              </button>
            </li>
          );
        })}
        {filteredOptions.length === 0 ? (
          <li className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400">No results</li>
        ) : null}
      </ul>
      {showAdd ? (
        <div className="shrink-0 border-t border-slate-200 p-2 dark:border-slate-600">
          <button
            type="button"
            className="flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-[color:var(--dash-accent,#111111)] transition hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label={addAriaLabel ?? "Create"}
            onClick={() => {
              setOpen(false);
              onAdd?.();
            }}
          >
            <Plus className="size-4" strokeWidth={2.5} aria-hidden />
            <span>{addLabel ?? addAriaLabel ?? "Create"}</span>
          </button>
        </div>
      ) : null}
    </div>
  );

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={!canOpen}
        aria-haspopup="listbox"
        aria-expanded={open}
        onBlur={onBlur}
        onClick={() => canOpen && setOpen((v) => !v)}
        className={triggerClass}
      >
        <div className="flex w-full items-start justify-between gap-2">
          {selectedOptions.length === 0 ? (
            <span className="truncate py-0.5 text-slate-400 dark:text-slate-500">{placeholder}</span>
          ) : (
            <div className="flex max-h-[min(12rem,40vh)] min-w-0 flex-1 flex-wrap content-start gap-1.5 overflow-y-auto py-0.5">
              {selectedOptions.map((opt) => (
                <span
                  key={opt.value}
                  className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[length:var(--dash-text-xs,0.75rem)] leading-snug text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span className="min-w-0 break-words">{opt.label}</span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="shrink-0 rounded p-0.5 hover:bg-slate-200 dark:hover:bg-slate-700"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleOne(opt.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        toggleOne(opt.value);
                      }
                    }}
                  >
                    <X className="size-3.5" />
                  </span>
                </span>
              ))}
            </div>
          )}
          <ChevronDown className={cn("mt-1 size-4 shrink-0 transition", open && "rotate-180")} />
        </div>
      </button>
      {open && canOpen && (portaled && typeof document !== "undefined" ? createPortal(panel, document.body) : panel)}
    </div>
  );
}
