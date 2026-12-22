"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { renderEntityHistoryCategoryPanel } from "./entity-history-category-panels";
import type {
  EntityHistoryCategory,
  EntityHistoryScope,
  EntityHistoryStatusOption,
} from "./entity-history-types";

type Props = {
  scope: EntityHistoryScope;
  categories: EntityHistoryCategory[];
  defaultCategory?: EntityHistoryCategory;
  className?: string;
};

const NO_STATUS_OPTIONS: EntityHistoryStatusOption[] = [];
const ignoreStatusOptions = () => {};
const ignoreStatusChange = () => {};

/** One History category (e.g. Jobs) as a plain related-list table — no status filters. */
export function EntityHistoryCategorySection({
  scope,
  category,
}: {
  scope: EntityHistoryScope;
  category: EntityHistoryCategory;
}) {
  return renderEntityHistoryCategoryPanel(category, {
    scope,
    status: "",
    onStatusChange: ignoreStatusChange,
    statusOptions: NO_STATUS_OPTIONS,
    onStatusOptionsChange: ignoreStatusOptions,
  });
}

/**
 * Related-record History tab (jobs / quotes / invoices / POs…) with
 * category subtabs + status-wise filters. Separate from audit Timeline.
 */
export function EntityHistoryTab({
  scope,
  categories,
  defaultCategory,
  className,
}: Props) {
  const t = useTranslations("Dashboard.common.historyTab");
  const initial =
    defaultCategory && categories.includes(defaultCategory)
      ? defaultCategory
      : categories[0];
  const [category, setCategory] = React.useState<EntityHistoryCategory>(initial);
  const [statusByCategory, setStatusByCategory] = React.useState<
    Partial<Record<EntityHistoryCategory, string>>
  >({});
  const [statusOptionsByCategory, setStatusOptionsByCategory] = React.useState<
    Partial<Record<EntityHistoryCategory, EntityHistoryStatusOption[]>>
  >({});

  React.useEffect(() => {
    if (!categories.includes(category)) {
      setCategory(categories[0] ?? "jobs");
    }
  }, [categories, category]);

  const status = statusByCategory[category] ?? "";
  const statusOptions = statusOptionsByCategory[category] ?? [];

  const setStatus = React.useCallback(
    (next: string) => {
      setStatusByCategory((prev) => ({ ...prev, [category]: next }));
    },
    [category],
  );

  const setStatusOptions = React.useCallback(
    (next: EntityHistoryStatusOption[]) => {
      setStatusOptionsByCategory((prev) => ({ ...prev, [category]: next }));
    },
    [category],
  );

  if (categories.length === 0) return null;

  return (
    <div className={cn("flex min-w-0 flex-col gap-3 pt-3", className)}>
      <div
        role="tablist"
        aria-label={t("categoriesAria")}
        className="flex flex-wrap gap-4 border-b border-slate-100 dark:border-slate-800"
      >
        {categories.map((id) => {
          const active = category === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(id)}
              className={cn(
                "-mb-px border-b-2 px-0.5 py-2 text-[13px] font-medium transition",
                active
                  ? "border-[color:var(--dash-accent,#0f172a)] text-[color:var(--dash-accent,#0f172a)]"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
              )}
            >
              {t(`categories.${id}`)}
            </button>
          );
        })}
      </div>

      {renderEntityHistoryCategoryPanel(category, {
        scope,
        status,
        onStatusChange: setStatus,
        statusOptions,
        onStatusOptionsChange: setStatusOptions,
      })}
    </div>
  );
}
