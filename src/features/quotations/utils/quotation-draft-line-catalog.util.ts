import { parseItemNumber, resolveItemDefaultMarkup } from "@/features/items/utils/item-pricing.util";
import { catalogSellingPriceNumber } from "@/features/items/utils/item-selling-price.util";

type CatalogLike = {
  cost_price?: string | number | null;
  selling_price?: string | number | null;
  default_markup?: string | number | null;
  markup?: string | number | null;
  installation_hours?: string | number | null;
};

export type QuotationDraftLineCatalogPricing = {
  costPrice: number;
  markupPercentage: number;
  defaultMarkup: number;
  sellingPrice: number;
  installationHours: number;
};

/** Pull cost / markup / sell / install hours from a catalog item or prebuild. */
export function quotationDraftLineCatalogPricing(
  item: CatalogLike | null | undefined,
  sellOverride?: number,
): QuotationDraftLineCatalogPricing {
  const costPrice = parseItemNumber(item?.cost_price);
  const defaultMarkup = resolveItemDefaultMarkup(item);
  const markupPercentage = defaultMarkup;
  const fromCatalog = catalogSellingPriceNumber(item);
  const sellingPrice =
    typeof sellOverride === "number" && Number.isFinite(sellOverride) && sellOverride >= 0
      ? sellOverride
      : fromCatalog;
  const rawHours = parseItemNumber(item?.installation_hours);
  const installationHours = rawHours > 0 ? rawHours : 0;
  return { costPrice, markupPercentage, defaultMarkup, sellingPrice, installationHours };
}
