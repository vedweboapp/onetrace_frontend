import type { Item } from "@/features/items/types/item.types";
import { getOrgCurrencySettings } from "@/shared/money/org-currency.store";

export type CompositeComponentPriceRow = {
  child_item: string;
  quantity: string;
};

export function formatCompositePriceInput(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "0";
  const decimals = getOrgCurrencySettings().decimalPlaces;
  return Number(amount.toFixed(decimals)).toString();
}

type PricedItem = Pick<Item, "id" | "cost_price" | "selling_price"> &
  Partial<Pick<Item, "item_type" | "base_pay_per_hour" | "client_charge_per_hour">>;

function firstFinite(...values: unknown[]): number {
  for (const v of values) {
    if (v == null || v === "") continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return Number.NaN;
}

/**
 * Sum of component prices for composite cost / selling defaults.
 * Parts: cost/selling price × quantity. Labour: base pay/hr (cost) and client charge/hr (sell) × install hours.
 */
export function sumCompositeComponentPrices(
  rows: CompositeComponentPriceRow[],
  items: PricedItem[],
): { cost: number; sell: number } {
  const byId = new Map(items.map((item) => [item.id, item]));
  let cost = 0;
  let sell = 0;
  for (const row of rows) {
    const id = Number.parseInt(row.child_item, 10);
    if (!Number.isFinite(id) || id <= 0) continue;
    const item = byId.get(id);
    if (!item) continue;
    const qtyRaw = Number.parseFloat(row.quantity);
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 0;
    const isLabour = item.item_type === "service";
    const itemCost = isLabour
      ? firstFinite(item.base_pay_per_hour, item.cost_price)
      : firstFinite(item.cost_price);
    const itemSell = isLabour
      ? firstFinite(item.client_charge_per_hour, item.selling_price)
      : firstFinite(item.selling_price);
    if (Number.isFinite(itemCost)) cost += itemCost * qty;
    if (Number.isFinite(itemSell)) sell += itemSell * qty;
  }
  return { cost, sell };
}
