"use client";

import type { ReactNode } from "react";
import { cn } from "@/core/utils/http.util";

export type DetailBusinessCardField = {
  key: string;
  label: ReactNode;
  value: ReactNode;
};

type Props = {
  /** Optional leading mark (initials, logo, icon). */
  avatar?: ReactNode;
  /** Primary title shown beside the avatar. */
  title?: ReactNode;
  /** Optional status / badge on the right of the header. */
  badge?: ReactNode;
  /** Up to 5 glanceable fields. */
  fields: DetailBusinessCardField[];
  className?: string;
};

/**
 * SaaS-style summary strip for entity detail pages.
 * Sits under tabs / above tab content so key facts stay visible on every tab.
 */
export function DetailBusinessCard({ avatar, title, badge, fields, className }: Props) {
  const visible = fields.filter((f) => f != null).slice(0, 5);
  if (visible.length === 0 && !title && !avatar) return null;

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/80 to-sky-50/40",
        "shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_rgba(15,23,42,0.04)]",
        "dark:border-slate-800 dark:from-slate-950 dark:via-slate-950 dark:to-slate-900/80 dark:shadow-none",
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 w-1/3 bg-[radial-gradient(circle_at_top_right,rgba(14,165,233,0.12),transparent_60%)] dark:bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.08),transparent_60%)]"
      />

      {(avatar || title || badge) && (
        <div className="relative flex items-center gap-3 border-b border-slate-200/70 px-4 py-3 sm:px-5 dark:border-slate-800">
          {avatar ? <div className="shrink-0">{avatar}</div> : null}
          <div className="min-w-0 flex-1">
            {title ? (
              <h2 className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {title}
              </h2>
            ) : null}
          </div>
          {badge ? <div className="shrink-0">{badge}</div> : null}
        </div>
      )}

      {visible.length > 0 ? (
        <div
          className={cn(
            "relative grid gap-px bg-slate-200/60 dark:bg-slate-800",
            visible.length === 1 && "grid-cols-1",
            visible.length === 2 && "grid-cols-1 sm:grid-cols-2",
            visible.length === 3 && "grid-cols-1 sm:grid-cols-3",
            visible.length === 4 && "grid-cols-2 lg:grid-cols-4",
            visible.length >= 5 && "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5",
          )}
        >
          {visible.map((field) => (
            <div
              key={field.key}
              className="bg-white/90 px-4 py-3 sm:px-5 dark:bg-slate-950/90"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                {field.label}
              </p>
              <div className="mt-1 min-w-0 text-sm font-medium text-slate-900 dark:text-slate-100">
                {field.value ?? "—"}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export function DetailBusinessCardAvatar({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-10 items-center justify-center rounded-xl bg-slate-900 text-sm font-semibold tracking-wide text-white",
        "dark:bg-sky-500 dark:text-slate-950",
        className,
      )}
    >
      {initials}
    </span>
  );
}
