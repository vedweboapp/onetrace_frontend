"use client";

import * as React from "react";
import type { Item } from "@/features/items/types/item.types";
import { parseItemNumber, resolveItemDefaultMarkup } from "@/features/items/utils/item-pricing.util";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { LineItemsCell, type LineItemsColumn } from "@/shared/ui";

type PartLike = Pick<
  Item,
  | "cost_price"
  | "selling_price"
  | "default_markup"
  | "installation_hours"
  | "base_pay_per_hour"
  | "benefit_cost_per_hour_type"
  | "benefit_cost_per_hour"
  | "margin_cost_per_hour_type"
  | "margin_cost_per_hour"
  | "other_charges_per_hour_type"
  | "other_charges_per_hour"
  | "client_charge_per_hour"
> & {
  markup?: string | number | null;
};

export type CompositePartColumnLabels = {
  name: string;
  costPrice: string;
  sellPrice: string;
  markup: string;
  quantity: string;
  installHours: string;
};

/** Name | Cost | Sell | Markup | Qty (parts) or Name | Base Pay | Benefit | Margin | Other | Client Charge | Install Hrs (labour). */
export function compositePartColumns(
  labels: CompositePartColumnLabels,
  opts?: { nameRequired?: boolean; mode?: "all" | "parts" | "labour" },
): LineItemsColumn[] {
  const mode = opts?.mode ?? "all";
  if (mode === "labour") {
    return [
      { id: "name", header: labels.name, required: opts?.nameRequired },
      { id: "basePay", header: "Base Pay/hr", width: "w-[7.5rem]", align: "right" },
      { id: "benefit", header: "Benefit/hr", width: "w-[6.5rem]", align: "right" },
      { id: "margin", header: "Margin/hr", width: "w-[6.5rem]", align: "right" },
      { id: "other", header: "Other/hr", width: "w-[6.5rem]", align: "right" },
      { id: "clientCharge", header: "Client Charge/hr", width: "w-[8.5rem]", align: "right" },
      { id: "hours", header: labels.installHours, width: "w-[7rem]", align: "center" },
    ];
  }
  if (mode === "parts") {
    return [
      { id: "name", header: labels.name, required: opts?.nameRequired },
      { id: "cost", header: "Unit Price", width: "w-[7rem]", align: "right" },
      { id: "markup", header: labels.markup, width: "w-[5.5rem]", align: "right" },
      { id: "sell", header: "Selling Price", width: "w-[7rem]", align: "right" },
      { id: "qty", header: labels.quantity, width: "w-[7.5rem]", align: "center" },
      { id: "discount", header: "Discount", width: "w-[8.5rem]", align: "right" },
      { id: "tax", header: "Sales Tax", width: "w-[13rem]", align: "left" },
      { id: "total", header: "Total", width: "w-[7.5rem]", align: "right" },
    ];
  }
  const cols: LineItemsColumn[] = [
    { id: "name", header: labels.name, required: opts?.nameRequired },
    { id: "cost", header: "Unit Price", width: "w-[7.5rem]", align: "right" },
    { id: "markup", header: labels.markup, width: "w-[6rem]", align: "right" },
    { id: "sell", header: "Selling Price", width: "w-[7.5rem]", align: "right" },
  ];
  if (mode === "all") {
    cols.push({ id: "qty", header: labels.quantity, width: "w-[8rem]", align: "center" });
    cols.push({ id: "hours", header: labels.installHours, width: "w-[7rem]", align: "right" });
  }
  return cols;
}

const muted = "tabular-nums text-slate-600 dark:text-slate-400";

function formatLabourPart(
  type: unknown,
  value: unknown,
  money: (v: string | number | null | undefined) => string,
): string {
  if (value == null || String(value).trim() === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return type === "fixed" ? money(n) : `${n}%`;
}

/** Base pay, benefit, margin, other charges and client charge cells for a labour item. */
export function CompositeLabourPriceCells({ item }: { item: PartLike | null | undefined }) {
  const { formatMoneyValue } = useOrgCurrency();
  if (!item) {
    return (
      <>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
      </>
    );
  }
  return (
    <>
      <LineItemsCell align="right" className={muted}>
        {formatMoneyValue(item.base_pay_per_hour ?? item.cost_price)}
      </LineItemsCell>
      <LineItemsCell align="right" className={muted}>
        {formatLabourPart(item.benefit_cost_per_hour_type, item.benefit_cost_per_hour, formatMoneyValue)}
      </LineItemsCell>
      <LineItemsCell align="right" className={muted}>
        {formatLabourPart(item.margin_cost_per_hour_type, item.margin_cost_per_hour, formatMoneyValue)}
      </LineItemsCell>
      <LineItemsCell align="right" className={muted}>
        {formatLabourPart(item.other_charges_per_hour_type, item.other_charges_per_hour, formatMoneyValue)}
      </LineItemsCell>
      <LineItemsCell align="right" className="tabular-nums font-medium text-slate-800 dark:text-slate-100">
        {formatMoneyValue(item.client_charge_per_hour ?? item.selling_price)}
      </LineItemsCell>
    </>
  );
}

/** Cost, sell and markup cells for one part (read from the selected item). */
export function CompositePartPriceCells({ item }: { item: PartLike | null | undefined }) {
  const { formatMoneyValue } = useOrgCurrency();
  if (!item) {
    return (
      <>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
        <LineItemsCell align="right" className={muted}>—</LineItemsCell>
      </>
    );
  }
  return (
    <>
      <LineItemsCell align="right" className={muted}>{formatMoneyValue(item.cost_price)}</LineItemsCell>
      <LineItemsCell align="right" className={muted}>{formatMoneyValue(item.selling_price)}</LineItemsCell>
      <LineItemsCell align="right" className={muted}>{`${resolveItemDefaultMarkup(item)}%`}</LineItemsCell>
    </>
  );
}

/** Install hours cell for one part. */
export function CompositePartHoursCell({ item }: { item: PartLike | null | undefined }) {
  const hours = parseItemNumber(item?.installation_hours);
  return (
    <LineItemsCell align="right" className={muted}>
      {item && hours > 0 ? hours : "—"}
    </LineItemsCell>
  );
}
