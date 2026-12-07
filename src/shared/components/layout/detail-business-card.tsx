"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import {
  DetailMetricCard,
  DetailMetricsGrid,
  DetailPanelCard,
} from "./detail-metric-card";

export type DetailBusinessCardField = {
  key: string;
  label: ReactNode;
  value: ReactNode;
};

/** Collapse when there is enough glanceable data to justify a section toggle. */
const COLLAPSIBLE_MIN_FIELDS = 4;

type Props = {
  /** Optional leading mark (initials, logo, icon). */
  avatar?: ReactNode;
  /** Entity name shown in the section header (right side). */
  title?: ReactNode;
  /** Optional status / badge on the right of the header. */
  badge?: ReactNode;
  /** Section heading; defaults to “Business Card”. */
  sectionTitle?: ReactNode;
  fields: DetailBusinessCardField[];
  /**
   * When omitted, collapses only if there are enough fields.
   * Pass `false` for sparse summaries that should stay as a simple open panel.
   */
  collapsible?: boolean;
  className?: string;
};

/**
 * Entity glance panel — same flat/collapsible chrome and 2-column field grid
 * as detail “Details” sections (not a horizontal strip of cells).
 */
export function DetailBusinessCard({
  avatar,
  title,
  badge,
  sectionTitle,
  fields,
  collapsible,
  className,
}: Props) {
  const t = useTranslations("Dashboard.common.detail");
  const visible = fields.filter((f) => f != null);
  if (visible.length === 0 && !title && !avatar) return null;

  const canCollapse = collapsible ?? visible.length >= COLLAPSIBLE_MIN_FIELDS;
  const heading = sectionTitle ?? t("businessCard");

  const headerRight =
    avatar || title || badge ? (
      <div className="flex min-w-0 items-center gap-2">
        {avatar ? <div className="shrink-0">{avatar}</div> : null}
        {title ? (
          <span className="min-w-0 max-w-[10rem] truncate text-sm font-medium text-slate-700 sm:max-w-[16rem] dark:text-slate-200">
            {title}
          </span>
        ) : null}
        {badge ? <div className="shrink-0">{badge}</div> : null}
      </div>
    ) : undefined;

  return (
    <DetailPanelCard
      title={heading}
      headerRight={headerRight}
      collapsible={canCollapse}
      variant="card"
      className={cn(className)}
      bodyClassName="pt-1"
      toggleAriaLabel={t("toggleBusinessCard")}
    >
      <DetailMetricsGrid>
        {visible.map((field) => (
          <DetailMetricCard key={field.key} label={field.label}>
            {field.value ?? "—"}
          </DetailMetricCard>
        ))}
      </DetailMetricsGrid>
    </DetailPanelCard>
  );
}

export function DetailBusinessCardAvatar({
  label,
  className,
}: {
  label: string;
  className?: string;
}) {
  const initials =
    label
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";

  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold tracking-wide text-white",
        "dark:bg-sky-500 dark:text-slate-950",
        className,
      )}
    >
      {initials}
    </span>
  );
}
