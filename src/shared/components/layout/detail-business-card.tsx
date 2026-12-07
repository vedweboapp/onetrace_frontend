"use client";

import * as React from "react";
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
  label?: ReactNode;
  value?: ReactNode;
  /**
   * Full field control (e.g. `DetailEditableField`). When set, renders as-is
   * inside the metrics grid instead of a read-only metric card.
   */
  node?: ReactNode;
};

/** Collapse when there is enough glanceable data to justify a section toggle. */
const COLLAPSIBLE_MIN_FIELDS = 4;

type Props = {
  /**
   * @deprecated Ignored — Business Card header is title-only.
   */
  avatar?: ReactNode;
  /**
   * @deprecated Ignored — Business Card header is title-only.
   */
  title?: ReactNode;
  /**
   * @deprecated Ignored — Business Card header is title-only.
   */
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
  sectionTitle,
  fields,
  collapsible,
  className,
}: Props) {
  const t = useTranslations("Dashboard.common.detail");
  const visible = fields.filter((f) => f != null && (f.node != null || f.label != null));
  if (visible.length === 0) return null;

  const canCollapse = collapsible ?? visible.length >= COLLAPSIBLE_MIN_FIELDS;
  const heading = sectionTitle ?? t("businessCard");

  return (
    <DetailPanelCard
      title={heading}
      collapsible={canCollapse}
      variant="flat"
      className={cn(className)}
      toggleAriaLabel={t("toggleBusinessCard")}
    >
      <DetailMetricsGrid>
        {visible.map((field) =>
          field.node != null ? (
            <React.Fragment key={field.key}>{field.node}</React.Fragment>
          ) : (
            <DetailMetricCard key={field.key} label={field.label}>
              {field.value ?? "—"}
            </DetailMetricCard>
          ),
        )}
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
