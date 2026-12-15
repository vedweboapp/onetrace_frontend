"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import {
  catalogSellingPriceNumber,
  parseItemSellingPrice,
} from "@/features/items/utils/item-selling-price.util";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { AppButton, CheckmarkSelect, MoneyInput, NumericInput } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

export type OneOffAddPayload = {
  itemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  isComposite: boolean;
};

type Props = {
  readOnly?: boolean;
  onAdd: (payload: OneOffAddPayload) => void;
};

function isGoodsOrPrebuild(row: Item): boolean {
  if (row.is_composite) return true;
  return resolveItemType(row.item_type) !== "service";
}

export function QuotationSectionOneOffAdd({ readOnly = false, onAdd }: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";
  const formId = React.useId();

  const [items, setItems] = React.useState<Item[]>([]);
  const [pickedId, setPickedId] = React.useState("");
  const [quantity, setQuantity] = React.useState("1");
  const [unitPrice, setUnitPrice] = React.useState("");

  React.useEffect(() => {
    if (readOnly) return;
    let cancelled = false;
    (async () => {
      try {
        const { items: rows } = await fetchItemsPage(1, 20, { isActive: true, dropdown: true });
        if (!cancelled) setItems(rows.filter(isGoodsOrPrebuild));
      } catch {
        if (!cancelled) setItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [readOnly]);

  const options = React.useMemo(
    () => [
      { value: "", label: t("searchItemPlaceholder") },
      ...items.map((row) => ({
        value: String(row.id),
        label: row.name?.trim() || `#${row.id}`,
      })),
    ],
    [items, t],
  );

  const qty = Math.max(1, Number.parseFloat(quantity) || 1);
  const unit = parseItemSellingPrice(unitPrice);
  const lineTotal = qty * (unit > 0 ? unit : 0);
  const canSave = !readOnly && Boolean(pickedId);

  function handlePick(nextId: string) {
    setPickedId(nextId);
    if (!nextId) {
      setUnitPrice("");
      return;
    }
    const row = items.find((x) => String(x.id) === nextId);
    const price = catalogSellingPriceNumber(row);
    setUnitPrice(price > 0 ? String(price) : "");
  }

  function handleAdd() {
    if (!pickedId) return;
    const row = items.find((x) => String(x.id) === pickedId);
    if (!row) return;
    onAdd({
      itemId: row.id,
      name: row.name?.trim() || `#${row.id}`,
      unitPrice: parseItemSellingPrice(unitPrice) || catalogSellingPriceNumber(row),
      quantity: qty,
      isComposite: Boolean(row.is_composite),
    });
    setPickedId("");
    setUnitPrice("");
    setQuantity("1");
  }

  if (readOnly) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">{t("partsLabourOneOffReadonly")}</p>;
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950/40">
      <p className="text-xs text-slate-500 dark:text-slate-400">{t("partsLabourOneOffHint")}</p>
      <div className="flex min-w-0 flex-row flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1 basis-[12rem] sm:min-w-[14rem]">
          <CheckmarkSelect
            id={`${formId}-one-off`}
            portaled
            searchable
            listLabel={t("searchItemPlaceholder")}
            options={options}
            value={pickedId}
            emptyLabel={t("searchItemPlaceholder")}
            disabled={items.length === 0}
            onChange={handlePick}
            className="w-full"
          />
        </div>
        <div className="w-[6.5rem] shrink-0 sm:w-28">
          <NumericInput
            integer
            value={quantity}
            onChange={setQuantity}
            aria-label={t("qty")}
            placeholder={t("qty")}
            className="w-full"
          />
        </div>
        <div className="w-[7.5rem] shrink-0 sm:w-32">
          <MoneyInput
            size="sm"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            disabled={!pickedId}
            aria-label={t("unitPrice")}
            placeholder={t("unitPrice")}
            className="w-full"
            min={0}
            step="0.01"
          />
        </div>
        <div className="w-[7.5rem] shrink-0 sm:w-32">
          <div
            className={cn(
              "flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200",
            )}
            aria-label={t("lineTotal")}
          >
            {formatMoneyDisplay(lineTotal, loc)}
          </div>
        </div>
        <AppButton type="button" variant="secondary" size="sm" disabled={!canSave} onClick={handleAdd}>
          {t("partsLabourAddItem")}
        </AppButton>
      </div>
    </div>
  );
}
