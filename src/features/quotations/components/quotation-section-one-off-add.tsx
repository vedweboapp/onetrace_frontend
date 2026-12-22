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
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import {
  AppButton,
  CheckmarkSelect,
  FieldGroup,
  MoneyInput,
  NumericInput,
} from "@/shared/ui";

export type OneOffAddPayload = {
  itemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  costPrice?: number;
  markupPercentage?: number;
  defaultMarkup?: number;
  installationHours?: number;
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
        const { items: rows } = await fetchItemsPage(1, 50, { isActive: true, dropdown: true });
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
    const sell = parseItemSellingPrice(unitPrice) || catalogSellingPriceNumber(row);
    const pricing = quotationDraftLineCatalogPricing(row, sell);
    onAdd({
      itemId: row.id,
      name: row.name?.trim() || `#${row.id}`,
      unitPrice: pricing.sellingPrice,
      quantity: qty,
      costPrice: pricing.costPrice,
      markupPercentage: pricing.markupPercentage,
      defaultMarkup: pricing.defaultMarkup,
      installationHours: pricing.installationHours,
      isComposite: Boolean(row.is_composite),
    });
    setPickedId("");
    setUnitPrice("");
    setQuantity("1");
  }

  if (readOnly) {
    return (
      <div className="rounded-none border border-slate-200 bg-slate-50/80 px-4 py-6 text-center dark:border-slate-700 dark:bg-slate-900/40">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("partsLabourOneOffReadonly")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-[13px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
          {t("partsLabourTabOneOff")}
        </h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("partsLabourOneOffHint")}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_6.5rem_8rem_auto] sm:items-end">
        <FieldGroup label={t("searchItemPlaceholder")} htmlFor={`${formId}-one-off`}>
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
        </FieldGroup>

        <FieldGroup label={t("qty")} htmlFor={`${formId}-qty`}>
          <NumericInput
            id={`${formId}-qty`}
            integer
            value={quantity}
            onChange={setQuantity}
            aria-label={t("qty")}
            className="w-full"
          />
        </FieldGroup>

        <FieldGroup label={t("unitPrice")} htmlFor={`${formId}-price`}>
          <MoneyInput
            id={`${formId}-price`}
            size="sm"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            disabled={!pickedId}
            aria-label={t("unitPrice")}
            className="w-full"
            min={0}
            step="0.01"
          />
        </FieldGroup>

        <div className="flex flex-col gap-1.5 sm:pb-0.5">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t("lineTotal")}
          </span>
          <div className="flex h-9 items-center justify-between gap-3">
            <span className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">
              {formatMoneyDisplay(lineTotal, loc)}
            </span>
            <AppButton type="button" variant="primary" size="sm" disabled={!canSave} onClick={handleAdd}>
              {t("partsLabourAddItem")}
            </AppButton>
          </div>
        </div>
      </div>
    </div>
  );
}
