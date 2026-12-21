"use client";

import * as React from "react";
import type { Item } from "@/features/items/types/item.types";
import { parseItemNumber, resolveItemDefaultMarkup } from "@/features/items/utils/item-pricing.util";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { LineItemsCell, type LineItemsColumn } from "@/shared/ui";

type PartLike = Pick<Item, "cost_price" | "selling_price" | "default_markup" | "installation_hours"> & {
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

/** Name | Cost | Sell | Markup | Qty / Install hrs — shared by prebuild create, edit and detail. */
export function compositePartColumns(
  labels: CompositePartColumnLabels,
  opts?: { nameRequired?: boolean; mode?: "all" | "parts" | "labour" },
): LineItemsColumn[] {
  const mode = opts?.mode ?? "all";
  const cols: LineItemsColumn[] = [
    { id: "name", header: labels.name, required: opts?.nameRequired },
    { id: "cost", header: labels.costPrice, width: "w-[7.5rem]", align: "right" },
    { id: "sell", header: labels.sellPrice, width: "w-[7.5rem]", align: "right" },
    { id: "markup", header: labels.markup, width: "w-[6rem]", align: "right" },
  ];
  if (mode === "all" || mode === "parts") {
    cols.push({ id: "qty", header: labels.quantity, width: "w-[8rem]", align: "center" });
  }
  if (mode === "all" || mode === "labour") {
    cols.push({ id: "hours", header: labels.installHours, width: "w-[7rem]", align: "right" });
  }
  return cols;
}

const muted = "tabular-nums text-slate-600 dark:text-slate-400";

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
