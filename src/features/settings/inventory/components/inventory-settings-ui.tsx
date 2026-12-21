"use client";

import * as React from "react";
import { cn } from "@/core/utils/http.util";

export function SettingsTabIntro({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function SettingsSection({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950",
        className,
      )}
    >
      <header className="border-b border-slate-100 px-5 py-3.5 dark:border-slate-800/80">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
        {description ? (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
        ) : null}
      </header>
      <div className="divide-y divide-slate-100 px-5 dark:divide-slate-800/80">{children}</div>
    </section>
  );
}

export function SettingsRow({
  label,
  hint,
  children,
  htmlFor,
}: {
  label: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="grid gap-2 py-3.5 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center sm:gap-6">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700 dark:text-slate-200">
          {label}
        </label>
        {hint ? <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Row where the whole line is a label + description with a switch on the right. */
export function SettingsToggleRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: React.ReactNode;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const id = React.useId();
  return (
    <div className="flex items-start justify-between gap-6 py-3.5">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700 dark:text-slate-200">
          {label}
        </label>
        {hint ? <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p> : null}
      </div>
      <SettingsSwitch id={id} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

export function SettingsSwitch({
  id,
  checked,
  onChange,
  disabled,
  ariaLabel,
}: {
  id?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--dash-accent)]/40",
        checked ? "bg-[color:var(--dash-accent)]" : "bg-slate-300 dark:bg-slate-700",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "inline-block size-4 rounded-full bg-white shadow-sm transition-transform",
          checked ? "translate-x-[1.125rem]" : "translate-x-0.5",
        )}
      />
    </button>
  );
}

export function SettingsChoiceChip({
  active,
  onClick,
  children,
  disabled,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center justify-center gap-1.5 rounded-md border px-3 text-sm font-medium transition",
        active
          ? "border-[color:var(--dash-accent)] bg-[color:var(--dash-accent)]/10 text-[color:var(--dash-accent)]"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      {children}
    </button>
  );
}

export function SettingsChoiceGroup<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; label: React.ReactNode }>;
  onChange: (next: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <SettingsChoiceChip
          key={String(o.value)}
          active={o.value === value}
          onClick={() => onChange(o.value)}
          disabled={disabled}
        >
          {o.label}
        </SettingsChoiceChip>
      ))}
    </div>
  );
}

/** Decorative preview only — not a scannable symbol. */
export function BarcodePreview({ value, format }: { value: string; format: string }) {
  if (format === "qr") {
    const cells = Array.from({ length: 21 * 21 }, (_, i) => {
      const x = i % 21;
      const y = Math.floor(i / 21);
      const finder = (cx: number, cy: number) =>
        x >= cx && x < cx + 7 && y >= cy && y < cy + 7 &&
        (x === cx || x === cx + 6 || y === cy || y === cy + 6 || (x >= cx + 2 && x <= cx + 4 && y >= cy + 2 && y <= cy + 4));
      if (finder(0, 0) || finder(14, 0) || finder(0, 14)) return true;
      if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) return false;
      const code = value.charCodeAt((x * 7 + y * 3) % Math.max(value.length, 1)) || 0;
      return ((code * (x + 1) * (y + 3)) >> 2) % 2 === 0;
    });
    return (
      <svg viewBox="0 0 21 21" className="size-24" shapeRendering="crispEdges" aria-hidden>
        {cells.map((on, i) =>
          on ? <rect key={i} x={i % 21} y={Math.floor(i / 21)} width={1} height={1} className="fill-slate-900 dark:fill-slate-100" /> : null,
        )}
      </svg>
    );
  }

  const bars: number[] = [2, 1, 1];
  for (const ch of value || "0") {
    const c = ch.charCodeAt(0);
    bars.push((c % 3) + 1, ((c >> 2) % 2) + 1, ((c >> 3) % 3) + 1, ((c >> 1) % 2) + 1);
  }
  bars.push(1, 1, 2);
  let x = 0;
  const rects: Array<{ x: number; w: number }> = [];
  bars.forEach((w, i) => {
    if (i % 2 === 0) rects.push({ x, w });
    x += w;
  });

  return (
    <div className="inline-flex flex-col items-center">
      <svg viewBox={`0 0 ${x} 40`} className="h-14 w-56" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden>
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={0} width={r.w} height={40} className="fill-slate-900 dark:fill-slate-100" />
        ))}
      </svg>
      <span className="mt-1 font-mono text-xs tracking-[0.2em] text-slate-700 dark:text-slate-300">{value}</span>
    </div>
  );
}
