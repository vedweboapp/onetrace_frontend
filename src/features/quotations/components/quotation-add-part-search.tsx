"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ItemSourceSearch, type ItemSourcePick } from "@/features/items/components/item-source-search";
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
  groupId?: number | null;
  groupName?: string | null;
};

function toAddPartPick(pick: ItemSourcePick): AddPartPick {
  const pricing = quotationDraftLineCatalogPricing(pick.item, pick.catalogueSell);
  return {
    itemId: pick.itemId,
    name: pick.name,
    unitPrice: pricing.sellingPrice,
    costPrice: pricing.costPrice,
    markupPercentage: pricing.markupPercentage,
    defaultMarkup: pricing.defaultMarkup,
    installationHours: pricing.installationHours,
    isComposite: pick.item ? Boolean(pick.item.is_composite) : pick.source !== "item",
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
