"use client";

import * as React from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/core/utils/http.util";

export type EntityPathSegment = {
  label: string;
  href?: string;
  /** Prefer over href when staying in-host (e.g. quote-embedded catalogue). */
  onClick?: () => void;
};

type Props = {
  segments: EntityPathSegment[];
  className?: string;
  /** Compact style for dense chrome title rows. */
  compact?: boolean;
  /** Accessible name for the breadcrumb nav. */
  ariaLabel?: string;
};

export function EntityPathBreadcrumb({
  segments,
  className,
  compact = false,
  ariaLabel = "Breadcrumb",
}: Props) {
  const visible = segments.filter((s) => s.label.trim());
  if (visible.length === 0) return null;

  return (
    <nav
      aria-label={ariaLabel}
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5",
        compact ? "text-sm font-semibold" : "text-sm",
        className,
      )}
    >
      {visible.map((segment, index) => {
        const isLast = index === visible.length - 1;
        return (
          <React.Fragment key={`${segment.label}-${index}`}>
            {index > 0 ? (
              <span className="shrink-0 text-slate-400 dark:text-slate-500" aria-hidden>
                /
              </span>
            ) : null}
            {!isLast && segment.onClick ? (
              <button
                type="button"
                onClick={segment.onClick}
                className={cn(
                  "min-w-0 truncate transition hover:underline",
                  compact
                    ? "font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                    : "font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100",
                )}
              >
                {segment.label}
              </button>
            ) : segment.href && !isLast ? (
              <Link
                href={segment.href}
                className={cn(
                  "min-w-0 truncate transition hover:underline",
                  compact
                    ? "font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-slate-100"
                    : "font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100",
                )}
              >
                {segment.label}
              </Link>
            ) : (
              <span
                className={cn(
                  "min-w-0 truncate",
                  isLast
                    ? "font-semibold text-slate-900 dark:text-slate-100"
                    : "font-medium text-slate-500 dark:text-slate-400",
                )}
                aria-current={isLast ? "page" : undefined}
              >
                {segment.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}
