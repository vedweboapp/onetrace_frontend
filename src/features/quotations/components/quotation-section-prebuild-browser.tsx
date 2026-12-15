"use client";

import * as React from "react";
import { Package, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import { catalogSellingPriceNumber } from "@/features/items/utils/item-selling-price.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { AppButton, DataTableRowActionsMenu, ListPageSearchField } from "@/shared/ui";

export type PrebuildAddPayload = {
  itemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
};

type Props = {
  readOnly?: boolean;
  onAdd: (payload: PrebuildAddPayload) => void;
};

export function QuotationSectionPrebuildBrowser({ readOnly = false, onAdd }: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";

  const [rows, setRows] = React.useState<Item[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [qtyByItem, setQtyByItem] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { items } = await fetchItemsPage(1, 20, {
          isActive: true,
          dropdown: true,
          isComposite: true,
        });
        if (!cancelled) setRows(items.filter((row) => row.is_composite));
      } catch {
        if (!cancelled) setRows([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const q = search.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    if (!q) return rows;
    return rows.filter((row) => (row.name?.trim() || `#${row.id}`).toLowerCase().includes(q));
  }, [rows, q]);

  function addRow(row: Item) {
    if (readOnly) return;
    const qty = Math.max(1, Number.parseFloat(qtyByItem[row.id] ?? "1") || 1);
    onAdd({
      itemId: row.id,
      name: row.name?.trim() || `#${row.id}`,
      unitPrice: catalogSellingPriceNumber(row),
      quantity: qty,
    });
    setQtyByItem((prev) => ({ ...prev, [row.id]: "1" }));
  }

  return (
    <div className="space-y-4">
      <ListPageSearchField
        value={search}
        onCommit={setSearch}
        className="min-w-[12rem] sm:max-w-sm"
      />

      {loading ? (
        <div className="space-y-2">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("partsLabourPrebuildEmpty")}</p>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          {filtered.map((row) => {
            const price = catalogSellingPriceNumber(row);
            return (
              <li
                key={row.id}
                className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap"
              >
                <Package className="size-4 shrink-0 text-slate-400" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                    {row.name?.trim() || `#${row.id}`}
                  </p>
                  <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {formatMoneyDisplay(price, loc)}
                  </p>
                </div>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={qtyByItem[row.id] ?? "1"}
                  disabled={readOnly}
                  onChange={(e) =>
                    setQtyByItem((prev) => ({ ...prev, [row.id]: e.target.value }))
                  }
                  className="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
                  aria-label={t("qty")}
                />
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={readOnly}
                  className="gap-1"
                  onClick={() => addRow(row)}
                >
                  <Plus className="size-3.5" aria-hidden />
                  {t("partsLabourAddItem")}
                </AppButton>
                <DataTableRowActionsMenu
                  menuAriaLabel={t("rowActions")}
                  items={[
                    {
                      id: "add",
                      label: t("partsLabourAddItem"),
                      icon: Plus,
                      onSelect: () => addRow(row),
                    },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
