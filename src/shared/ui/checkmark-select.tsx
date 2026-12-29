"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import type { CSSProperties } from "react";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import { FieldGroup } from "./field-primitives";
import { LockedSurfaceField } from "./locked-surface-field";

/** Portaled lists are under `document.body` and skip inherited theme vars; copy from trigger. */
function readDashAccent(el: HTMLElement | null): string {
  if (!el) return "#111111";
  const v = getComputedStyle(el).getPropertyValue("--dash-accent").trim();
  return v || "#111111";
}

function readDashOnAccent(el: HTMLElement | null): string {
  if (!el) return "#ffffff";
  const v = getComputedStyle(el).getPropertyValue("--dash-on-accent").trim();
  return v || "#ffffff";
}

export type CheckmarkSelectOption = {
  value: string;
  label: string;
};

type Props = {
  id?: string;

  label?: string;
  options: CheckmarkSelectOption[];
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;

  onTriggerFocus?: (e: React.FocusEvent<HTMLButtonElement>) => void;

  onTriggerBlur?: (e: React.FocusEvent<HTMLButtonElement>) => void;
  className?: string;
  /** Minimum width of the portaled option list (px). Useful for icon-only triggers. */
  menuMinWidth?: number;
  /** Stacking order for the portaled option list. */
  portalZIndex?: number;
  listLabel?: string;
  disabled?: boolean;

  invalid?: boolean;

  emptyLabel?: string;
  /** Message when the open list has no matching options (default: "No results"). */
  listEmptyLabel?: string;
  portaled?: boolean;
  /** Compact trigger (e.g. pagination page size). */
  size?: "md" | "sm";
  /** When false, selected option is indicated by accent text only (no check icon). */
  showCheckmarks?: boolean;
  /** e.g. "Rows per page" when the visible label is omitted */
  buttonAriaLabel?: string;
  /** Opening direction; `"auto"` flips based on viewport space. */
  side?: "top" | "bottom" | "auto";
  /** Enables option search input inside dropdown. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /**
   * When true, shows a compact clear control inside the trigger (when a value is set)
   * and a small clear control at the top of the dropdown list.
   */
  clearable?: boolean;
  /** Accessible label for the clear control (recommended when `clearable` is true). */
  clearAriaLabel?: string;
  /** Opens the related create form (shows a + control on the trigger and in the dropdown). */
  onAdd?: () => void;
  /** Accessible label for the add control (recommended when `onAdd` is set). */
  addAriaLabel?: string;
  /** Visible label for the add action in the dropdown footer. */
  addLabel?: string;
  /** Shows a red asterisk after the field label. */
  required?: boolean;
  /** Label when `value` is set but missing from `options` (e.g. after async reload). */
  fallbackLabel?: string;
  /** When true, the field cannot be opened or changed (parent context). */
  locked?: boolean;
  /** Tooltip shown on hover/focus when `locked` is true. */
  lockedHint?: string;
  /** Called when the dropdown opens or closes (e.g. to lazy-load options). */
  onOpenChange?: (open: boolean) => void;
  /** Called when the search query changes inside the dropdown. */
  onSearchChange?: (search: string) => void;
};

const DROPDOWN_GAP = 4;
const DROPDOWN_MIN_SPACE = 120;
const DROPDOWN_PREFERRED_MAX = 240;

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
  side: "top" | "bottom" | "auto",
  menuMinWidth = 0,
): DropdownPlacement {
  const r = anchor.getBoundingClientRect();
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  const pad = 8;
  const spaceBelow = vh - r.bottom - DROPDOWN_GAP;
  const spaceAbove = r.top - DROPDOWN_GAP;

  let openUp = false;
  if (side === "top") openUp = true;
  else if (side === "bottom") openUp = false;
  else openUp = spaceBelow < DROPDOWN_PREFERRED_MAX && spaceAbove > spaceBelow;

  const maxHeight = Math.max(
    80,
    Math.min(DROPDOWN_PREFERRED_MAX, (openUp ? spaceAbove : spaceBelow) - 8),
  );

  const width = Math.min(
    Math.max(r.width, menuMinWidth),
    Math.max(80, vw - pad * 2),
  );

  // Prefer left-align to the trigger; if that overflows the viewport, right-align
  // to the trigger, then clamp into the padded viewport.
  let left = r.left;
  if (left + width > vw - pad) {
    left = r.right - width;
  }
  left = Math.min(Math.max(pad, left), vw - pad - width);

  if (openUp) {
    return {
      top: r.top - DROPDOWN_GAP,
      left,
      width,
      transform: "translateY(-100%)",
      maxHeight,
      openUp: true,
    };
  }

  return {
    top: r.bottom + DROPDOWN_GAP,
    left,
    width,
    transform: "none",
    maxHeight,
    openUp: false,
  };
}

function useDropdownPlacement(
  open: boolean,
  anchorRef: React.RefObject<HTMLElement | null>,
  side: "top" | "bottom" | "auto" = "auto",
  menuMinWidth = 0,
) {
  const [placement, setPlacement] = React.useState<DropdownPlacement>({
    top: 0,
    left: 0,
    width: 0,
    transform: "none",
    maxHeight: DROPDOWN_PREFERRED_MAX,
    openUp: false,
  });

  const update = React.useCallback(() => {
    const el = anchorRef.current;
    if (!el || !open) return;
    setPlacement(measureDropdownPlacement(el, side, menuMinWidth));
  }, [open, anchorRef, side, menuMinWidth]);

  React.useLayoutEffect(() => {
    update();
    if (!open) return;
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, update]);

  return placement;
}

export function CheckmarkSelect({
  id,
  label,
  options,
  value,
  onChange,
  onBlur,
  onTriggerFocus,
  onTriggerBlur,
  className,
  menuMinWidth,
  portalZIndex = 10000000,
  listLabel = "Options",
  disabled,
  invalid,
  emptyLabel = "—",
  listEmptyLabel = "No results",
  portaled = true,
  size = "md",
  showCheckmarks = true,
  buttonAriaLabel,
  side = "auto",
  searchable = false,
  searchPlaceholder = "Search...",
  clearable = false,
  clearAriaLabel,
  onAdd,
  addAriaLabel,
  addLabel,
  required,
  fallbackLabel,
  locked = false,
  lockedHint,
  onOpenChange,
  onSearchChange,
}: Props) {
  const [open, setOpen] = React.useState(false);
  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const openChangeReadyRef = React.useRef(false);

  React.useEffect(() => {
    if (!openChangeReadyRef.current) {
      openChangeReadyRef.current = true;
      return;
    }
    onOpenChangeRef.current?.(open);
  }, [open]);
  const [search, setSearch] = React.useState("");
  const rootRef = React.useRef<HTMLDivElement>(null);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  // Defensively coerce value — callers may pass a number or object from the API
  const safeValue = typeof value === "string" ? value : String(value ?? "");
  const valueInOptions = React.useMemo(() => {
    const id = safeValue.trim();
    if (!id) return false;
    return options.some((opt) => opt.value.trim() === id);
  }, [options, safeValue]);

  const resolvedOptions = React.useMemo(() => {
    const id = safeValue.trim();
    if (!id || valueInOptions) return options;
    const label = fallbackLabel?.trim() || `#${id}`;
    return [{ value: id, label }, ...options];
  }, [options, safeValue, fallbackLabel, valueInOptions]);

  const selected = valueInOptions
    ? options.find((o) => o.value.trim() === safeValue.trim())
    : resolvedOptions.find((o) => o.value.trim() === safeValue.trim());
  const canClear = Boolean(clearable && !disabled && !locked && safeValue.trim() !== "");
  const showAdd = Boolean(onAdd && !locked);
  const canOpen = !locked && (!disabled || showAdd);
  const optionsLocked = Boolean(disabled && !locked);
  // Show add action only in dropdown footer, not on trigger.
  const useSplitTrigger = canClear;
  const resolvedMenuMinWidth = menuMinWidth ?? (size === "sm" ? 200 : 240);
  const dropdownPlacement = useDropdownPlacement(open, anchorRef, side, resolvedMenuMinWidth);
  const [portalAccent, setPortalAccent] = React.useState("#111111");
  const [portalOnAccent, setPortalOnAccent] = React.useState("#ffffff");

  React.useLayoutEffect(() => {
    if (!open || !portaled) return;
    const trig = triggerRef.current;
    setPortalAccent(readDashAccent(trig));
    setPortalOnAccent(readDashOnAccent(trig));
  }, [open, portaled]);

  React.useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  React.useEffect(() => {
    if (open) setSearch("");
  }, [open]);

  React.useEffect(() => {
    if (open) {
      onSearchChange?.(search);
    }
  }, [search, open, onSearchChange]);

  const displayLabel = selected?.label ?? emptyLabel;

  const listClasses = cn(
    "flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ring-1 ring-black/5 dark:border-slate-700 dark:bg-slate-900 dark:ring-white/10",
  );

  const optionTextSize = size === "sm" ? "text-xs" : "text-sm";
  const optionY = size === "sm" ? "py-2" : "py-2.5";
  const filteredOptions = React.useMemo(() => {
    const labelMatches = (opt: CheckmarkSelectOption, q: string) =>
      String(opt.label ?? "").toLowerCase().includes(q);
    if (onSearchChange && search.trim()) {
      const q = search.trim().toLowerCase();
      return options.filter((opt) => labelMatches(opt, q));
    }
    if (onSearchChange) return resolvedOptions;
    const q = search.trim().toLowerCase();
    if (!q) return resolvedOptions;
    return resolvedOptions.filter((opt) => labelMatches(opt, q));
  }, [resolvedOptions, options, search, onSearchChange]);

  function renderOptionList(extraStyle: CSSProperties, extraClass?: string) {
    const listMaxHeight = open ? dropdownPlacement.maxHeight : DROPDOWN_PREFERRED_MAX;
    return (
      <div
        ref={listRef}
        data-ot-checkmark-portal=""
        className={cn(listClasses, extraClass)}
        style={{ maxHeight: listMaxHeight, ...extraStyle }}
      >
        {canClear ? (
          <div className="flex items-center justify-end border-b border-slate-200 px-2 py-1 dark:border-slate-600">
            <button
              type="button"
              className={cn(
                "flex items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800",
                size === "sm" ? "size-6" : "size-7",
                "dark:hover:bg-slate-800 dark:hover:text-slate-100",
              )}
              aria-label={clearAriaLabel ?? "Clear"}
              onClick={() => {
                onChange("");
                setOpen(false);
              }}
            >
              <X className={size === "sm" ? "size-3" : "size-3.5"} strokeWidth={2} aria-hidden />
            </button>
          </div>
        ) : null}
        {searchable ? (
          <div className="p-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              className={cn(
                "h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[length:var(--dash-text-sm,0.875rem)] outline-none",
                "focus-visible:border-[color:var(--dash-accent,#111111)] focus-visible:ring-2 focus-visible:ring-[color:var(--dash-accent,#111111)]/20",
                "dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100",
              )}
            />
          </div>
        ) : null}
        <ul role="listbox" aria-label={listLabel} className="min-h-0 flex-1 overflow-auto py-1">
          {filteredOptions.map((opt) => {
            const isSelected = opt.value === safeValue;
            return (
              <li key={opt.value === "" ? "__empty__" : opt.value} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={optionsLocked}
                  onClick={() => {
                    if (optionsLocked) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center text-left transition",
                    showCheckmarks ? "gap-2 px-3" : "px-3",
                    optionY,
                    optionTextSize,
                    isSelected
                      ? showCheckmarks
                        ? "border-l-2 border-l-[color:var(--dash-accent,#111111)] bg-[color:var(--dash-accent,#111111)]/10 font-medium text-[color:var(--dash-accent,#111111)] dark:bg-[color:var(--dash-accent,#111111)]/20"
                        : "bg-[color:var(--dash-accent,#111111)]/10 font-medium text-[color:var(--dash-accent,#111111)] dark:bg-[color:var(--dash-accent,#111111)]/20"
                      : "text-slate-700 hover:bg-[color:var(--dash-accent,#111111)]/[0.06] dark:text-slate-200 dark:hover:bg-[color:var(--dash-accent,#111111)]/15",
                    optionsLocked && "pointer-events-none opacity-50",
                  )}
                >
                  {showCheckmarks ? (
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md border",
                        isSelected
                          ? "border-transparent bg-[color:var(--dash-accent,#111111)] text-[color:var(--dash-on-accent,#ffffff)] shadow-sm"
                          : "border-transparent bg-transparent text-transparent",
                      )}
                      aria-hidden
                    >
                      <Check className="size-3.5" strokeWidth={2.5} />
                    </span>
                  ) : null}
                  <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                </button>
              </li>
            );
          })}
          {filteredOptions.length === 0 ? (
            <li className="px-3 py-2 text-sm text-slate-500 dark:text-slate-400">{listEmptyLabel}</li>
          ) : null}
        </ul>
        {showAdd ? (
          <div className="shrink-0 border-t border-slate-200 p-2 dark:border-slate-600">
            <button
              type="button"
              className={cn(
                "flex w-full items-center justify-center gap-1.5 rounded-lg font-semibold text-[color:var(--dash-accent,#111111)] transition",
                "hover:bg-slate-50 dark:hover:bg-slate-800",
                size === "sm" ? "px-2 py-1.5 text-xs" : "px-3 py-2 text-sm",
              )}
              aria-label={addAriaLabel}
              onClick={() => {
                setOpen(false);
                onAdd?.();
              }}
            >
              <Plus className={size === "sm" ? "size-3.5" : "size-4"} strokeWidth={2.5} aria-hidden />
              <span>{addLabel ?? addAriaLabel ?? "Create"}</span>
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  const triggerClass = cn(
    "field-control flex w-full items-center justify-between gap-1.5 border text-left font-normal outline-none transition",
    size === "sm"
      ? "h-8 min-h-8 rounded-md px-2 text-[length:var(--dash-text-xs,0.75rem)] shadow-none"
      : "h-[var(--form-control-height,2.5rem)] min-h-[var(--form-control-height,2.5rem)] gap-2 rounded-md px-3 text-[length:var(--dash-body-size,0.875rem)] shadow-none",
    !canOpen
      ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-600"
      : cn(
          "cursor-pointer border-slate-200 bg-white text-slate-900",
          "hover:border-slate-300",
          "focus-visible:border-[color:var(--dash-accent,#111111)] focus-visible:ring-2 focus-visible:ring-[color:var(--dash-accent,#111111)]/20",
          open && "border-[color:var(--dash-accent,#111111)] ring-2 ring-[color:var(--dash-accent,#111111)]/20",
          "dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600",
          invalid &&
            "border-red-500 focus-visible:border-red-500 focus-visible:ring-red-500/25 dark:border-red-500",
        ),
  );

  const splitFrameClass = cn(
    "field-control flex w-full min-w-0 items-stretch overflow-hidden border text-left font-normal shadow-none outline-none transition",
    size === "sm"
      ? "h-8 min-h-8 rounded-md text-[length:var(--dash-text-xs,0.75rem)]"
      : "h-[var(--form-control-height,2.5rem)] min-h-[var(--form-control-height,2.5rem)] rounded-md text-[length:var(--dash-body-size,0.875rem)]",
    !canOpen
      ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-600"
      : cn(
          "border-slate-200 bg-white text-slate-900",
          "hover:border-slate-300",
          "focus-within:border-[color:var(--dash-accent,#111111)] focus-within:ring-2 focus-within:ring-[color:var(--dash-accent,#111111)]/20",
          open && "border-[color:var(--dash-accent,#111111)] ring-2 ring-[color:var(--dash-accent,#111111)]/20",
          "dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600",
          invalid && "border-red-500 focus-within:border-red-500 focus-within:ring-red-500/25 dark:border-red-500",
        ),
  );

  const openSplitButtonClass = cn(
    "flex min-w-0 flex-1 items-center justify-between gap-1.5 border-0 bg-transparent text-left font-normal outline-none transition",
    size === "sm"
      ? "px-2 text-[length:var(--dash-text-xs,0.75rem)]"
      : "gap-2 px-3 text-[length:var(--dash-body-size,0.875rem)]",
    !canOpen
      ? "cursor-not-allowed"
      : cn(
          "cursor-pointer hover:bg-slate-50",
          "focus-visible:z-[1] focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[color:var(--dash-accent,#111111)]/25 focus-visible:ring-inset",
          "dark:hover:bg-slate-800/90 dark:focus-visible:bg-slate-800/90",
        ),
  );

  const sideActionButtonClass = cn(
    "flex shrink-0 items-center justify-center border-l border-slate-200 bg-transparent outline-none transition dark:border-slate-600",
    size === "sm" ? "w-7" : "w-8",
    disabled
      ? "cursor-not-allowed text-slate-400"
      : cn(
          "cursor-pointer text-slate-500 hover:bg-slate-50 hover:text-slate-800",
          "focus-visible:z-[1] focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[color:var(--dash-accent,#111111)]/25 focus-visible:ring-inset",
          "dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:focus-visible:bg-slate-800/90",
        ),
  );

  const controlBody = (
    <>
      {useSplitTrigger ? (
        <div ref={anchorRef} className={splitFrameClass} data-invalid={invalid ? true : undefined}>
          <button
            ref={triggerRef}
            id={id}
            type="button"
            aria-label={buttonAriaLabel}
            aria-haspopup="listbox"
            aria-expanded={open}
            disabled={!canOpen}
            onFocus={(e) => onTriggerFocus?.(e)}
            onBlur={(e) => {
              onTriggerBlur?.(e);
              onBlur?.();
            }}
            onClick={() => canOpen && setOpen((o) => !o)}
            className={openSplitButtonClass}
          >
            <span className={cn("min-w-0 flex-1 truncate", !safeValue && "text-slate-400 dark:text-slate-500")}>
              {displayLabel}
            </span>
            <ChevronDown
              className={cn(
                "shrink-0 text-[color:var(--dash-accent,#111111)] opacity-80 transition dark:opacity-90",
                size === "sm" ? "size-3.5" : "size-4",
                open && canOpen && "rotate-180",
              )}
              aria-hidden
            />
          </button>
          {canClear ? (
            <button
              type="button"
              aria-label={clearAriaLabel ?? "Clear"}
              disabled={disabled}
              className={sideActionButtonClass}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (disabled) return;
                onChange("");
                setOpen(false);
              }}
            >
              <X className={size === "sm" ? "size-3" : "size-3.5"} strokeWidth={2} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : (
        <div ref={anchorRef} className="w-full min-w-0">
          <button
            ref={triggerRef}
            id={id}
            type="button"
            aria-label={buttonAriaLabel}
            aria-haspopup="listbox"
            aria-expanded={open}
            disabled={!canOpen}
            data-invalid={invalid ? true : undefined}
            onFocus={(e) => onTriggerFocus?.(e)}
            onBlur={(e) => {
              onTriggerBlur?.(e);
              onBlur?.();
            }}
            onClick={() => canOpen && setOpen((o) => !o)}
            className={triggerClass}
          >
            <span className={cn("truncate", !safeValue && "text-slate-400 dark:text-slate-500")}>{displayLabel}</span>
            <ChevronDown
              className={cn(
                "shrink-0 text-[color:var(--dash-accent,#111111)] opacity-80 transition dark:opacity-90",
                size === "sm" ? "size-3.5" : "size-4",
                open && canOpen && "rotate-180",
              )}
              aria-hidden
            />
          </button>
        </div>
      )}
      {open && canOpen && !portaled
        ? renderOptionList(
            {},
            cn(
              "absolute left-0 right-0 z-50 min-w-0",
              dropdownPlacement.openUp ? "bottom-full mb-1" : "top-full mt-1",
            ),
          )
        : null}
      {open && canOpen && portaled && typeof document !== "undefined"
        ? createPortal(
            renderOptionList(
              {
                position: "fixed",
                top: dropdownPlacement.top,
                left: dropdownPlacement.left,
                width: dropdownPlacement.width,
                transform: dropdownPlacement.transform,
                zIndex: portalZIndex,
                ["--dash-accent" as string]: portalAccent,
                ["--dash-on-accent" as string]: portalOnAccent,
              },
            ),
            document.body,
          )
        : null}
    </>
  );

  if (locked) {
    const lockedControl = <LockedSurfaceField id={id} value={displayLabel} hint={lockedHint} />;
    if (label) {
      return (
        <FieldGroup label={label} htmlFor={id} required={required} className={className}>
          {lockedControl}
        </FieldGroup>
      );
    }
    return <div className={cn("relative", className)}>{lockedControl}</div>;
  }

  const root = (
    <div ref={rootRef} className={cn("relative", label ? "w-full min-w-0" : className)}>
      {controlBody}
    </div>
  );

  if (label) {
    return (
      <FieldGroup label={label} htmlFor={id} required={required} className={className}>
        {root}
      </FieldGroup>
    );
  }

  return root;
}
