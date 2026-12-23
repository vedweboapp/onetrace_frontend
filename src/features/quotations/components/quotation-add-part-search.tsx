"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ItemSourceSearch, type ItemSourcePick } from "@/features/items/components/item-source-search";
import type { Item } from "@/features/items/types/item.types";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";

export type AddPartPick = {
  itemId: number;
  name: string;
  unitPrice: number;
  costPrice: number;
  markupPercentage: number;
  defaultMarkup: number;
  installationHours: number;
  isComposite: boolean;
  isService?: boolean;
  item?: Item;
  salesTaxId?: number | null;
  salesTaxRate?: number;
  groupId?: number | null;
  groupName?: string | null;
};

function extractSalesTax(item: Item | null | undefined): { id: number | null; rate: number } {
  const raw = item?.sales_tax_code;
  if (raw == null) return { id: null, rate: 0 };
  if (typeof raw === "number") return { id: raw, rate: 0 };
  return { id: raw.id ?? null, rate: raw.rate != null ? Number(raw.rate) || 0 : 0 };
}

function toAddPartPick(pick: ItemSourcePick): AddPartPick {
  const pricing = quotationDraftLineCatalogPricing(pick.item, pick.catalogueSell);
  const isService = pick.item ? resolveItemType(pick.item.item_type) === "service" : false;
  const tax = extractSalesTax(pick.item);
  return {
    itemId: pick.itemId,
    name: pick.name,
    unitPrice: pricing.sellingPrice,
    costPrice: pricing.costPrice,
    markupPercentage: pricing.markupPercentage,
    defaultMarkup: pricing.defaultMarkup,
    installationHours: pricing.installationHours,
    isComposite: pick.item ? Boolean(pick.item.is_composite) : pick.source !== "item",
    isService,
    item: pick.item ?? undefined,
    salesTaxId: tax.id,
    salesTaxRate: tax.rate,
    groupId: pick.groupId ?? null,
    groupName: pick.groupName ?? null,
  };
}

/** Billable "Add a part" search: Catalogue / Prebuild / Item. */
export function QuotationAddPartSearch({
  onPick,
  disabled,
}: {
  onPick: (pick: AddPartPick) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("Dashboard.quotations.draft");
  return (
    <ItemSourceSearch
      sources={["catalogue", "prebuild", "item"]}
      disabled={disabled}
      placeholder={t("partsLabourAddPartPlaceholder")}
      onPick={(pick) => onPick(toAddPartPick(pick))}
    />
  );
}
