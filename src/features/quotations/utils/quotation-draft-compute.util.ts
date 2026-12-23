import type { QuotationDraft } from "@/features/quotations/types/quotation-draft.types";
import { isOptionalQuoteSection } from "@/features/quotations/utils/quotation-section-type.util";

/** Money for quote payloads — 2 dp so float noise (e.g. 470.84000000000003) never hits the API. */
export function roundQuoteMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function draftPinTotal(pin: { quantity: number; selling_price: number }): number {
  const q = pin.quantity;
  const u = pin.selling_price;
  if (!Number.isFinite(q) || !Number.isFinite(u) || q < 0 || u < 0) return 0;
  return roundQuoteMoney(q * u);
}

export function draftPlotTotal(plot: { pins: Array<{ quantity: number; selling_price: number }> }): number {
  return roundQuoteMoney(plot.pins.reduce((acc, ln) => acc + draftPinTotal(ln), 0));
}

/** Service line total = unit selling price × time hours. */
export function draftServiceLineTotal(line: { selling_price: number; time_hours?: number }): number {
  const u = line.selling_price;
  const h = line.time_hours;
  if (!Number.isFinite(u) || u < 0) return 0;
  const hours = Number.isFinite(h) && (h as number) >= 0 ? (h as number) : 1;
  return roundQuoteMoney(u * hours);
}

export function draftSectionTotal(section: {
  services?: Array<{ selling_price: number; time_hours?: number }>;
  section_pins?: Array<{ quantity: number; selling_price: number }>;
  plots: Array<{ pins: Array<{ quantity: number; selling_price: number }> }>;
}): number {
  const services = (section.services ?? []).reduce((acc, ln) => acc + draftServiceLineTotal(ln), 0);
  const direct = (section.section_pins ?? []).reduce((acc, ln) => acc + draftPinTotal(ln), 0);
  const plots = section.plots.reduce((acc, p) => acc + draftPlotTotal(p), 0);
  return roundQuoteMoney(services + direct + plots);
}

/** Matches the VAT rate used on the quote PDF. */
export const QUOTE_VAT_RATE = 0.2;

type SummaryPin = { quantity: number; selling_price: number; cost_price?: number | null };
type SummaryService = { selling_price: number; cost_price?: number | null; time_hours?: number };

export type DraftSectionPricingSummary = {
  materialCost: number;
  materialSell: number;
  materialMarkup: number;
  labourCost: number;
  labourSell: number;
  labourMarkup: number;
  labourHours: number;
  subTotal: number;
  discountTotal: number;
  vat: number;
  total: number;
  grossProfit: number;
  /** Percentage of sub-total. */
  grossMargin: number;
};

function finite(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
}

/** Cost / markup / VAT breakdown for one section (parts incl. plot pins, plus labour). */
export function draftSectionPricingSummary(section: {
  services?: SummaryService[];
  section_pins?: SummaryPin[];
  plots?: Array<{ pins: SummaryPin[] }>;
}): DraftSectionPricingSummary {
  const pins = [...(section.section_pins ?? []), ...(section.plots ?? []).flatMap((p) => p.pins)];
  let materialCost = 0;
  let materialSell = 0;
  let discountTotal = 0;
  let lineTaxTotal = 0;
  let hasExplicitLineTax = false;
  for (const pin of pins) {
    const qty = finite(pin.quantity);
    materialCost += finite(pin.cost_price) * qty;
    const pinSub = draftPinTotal(pin);
    materialSell += pinSub;
    const p = pin as { discount?: number; discount_type?: "percentage" | "fixed"; sales_tax_rate?: number };
    const discVal = finite(p.discount);
    const discAmt =
      discVal > 0 ? (p.discount_type === "fixed" ? discVal : (pinSub * discVal) / 100) : 0;
    const afterDisc = Math.max(0, pinSub - discAmt);
    discountTotal += discAmt;
    if (typeof p.sales_tax_rate === "number" && Number.isFinite(p.sales_tax_rate) && p.sales_tax_rate > 0) {
      hasExplicitLineTax = true;
      lineTaxTotal += (afterDisc * p.sales_tax_rate) / 100;
    }
  }
  let labourCost = 0;
  let labourSell = 0;
  let labourHours = 0;
  for (const svc of section.services ?? []) {
    const hours = Number.isFinite(svc.time_hours) && (svc.time_hours as number) >= 0 ? (svc.time_hours as number) : 1;
    labourHours += hours;
    labourCost += finite(svc.cost_price) * hours;
    labourSell += draftServiceLineTotal(svc);
  }
  const subTotal = roundQuoteMoney(materialSell + labourSell);
  const roundedDiscount = roundQuoteMoney(discountTotal);
  const netSubTotal = roundQuoteMoney(Math.max(0, subTotal - roundedDiscount));
  const vat = hasExplicitLineTax
    ? roundQuoteMoney(lineTaxTotal)
    : roundQuoteMoney(netSubTotal * QUOTE_VAT_RATE);
  const grossProfit = roundQuoteMoney(netSubTotal - materialCost - labourCost);
  return {
    materialCost: roundQuoteMoney(materialCost),
    materialSell: roundQuoteMoney(materialSell),
    materialMarkup: roundQuoteMoney(materialSell - materialCost),
    labourCost: roundQuoteMoney(labourCost),
    labourSell: roundQuoteMoney(labourSell),
    labourMarkup: roundQuoteMoney(labourSell - labourCost),
    labourHours: Math.round(labourHours * 100) / 100,
    subTotal,
    discountTotal: roundedDiscount,
    vat,
    total: roundQuoteMoney(netSubTotal + vat),
    grossProfit,
    grossMargin: netSubTotal > 0 ? Math.round((grossProfit / netSubTotal) * 10000) / 100 : 0,
  };
}

/** Quote total: included primary/project sections only — optional sections are excluded. */
export function draftGrandTotal(draft: QuotationDraft): number {
  return roundQuoteMoney(
    draft.sections
      .filter((s) => s.included && !isOptionalQuoteSection(s))
      .reduce((acc, s) => acc + draftSectionTotal(s), 0),
  );
}

/** Sum section totals for API/PDF display, excluding optional sections. */
export function sumQuoteSectionsGrandTotal(
  sections: Array<{
    section_total?: number | null;
    kind?: Parameters<typeof isOptionalQuoteSection>[0]["kind"];
    section_type?: Parameters<typeof isOptionalQuoteSection>[0]["section_type"];
  }>,
): number {
  return roundQuoteMoney(
    sections.reduce((acc, s) => {
      if (isOptionalQuoteSection(s)) return acc;
      const n = typeof s.section_total === "number" && Number.isFinite(s.section_total) ? s.section_total : 0;
      return acc + n;
    }, 0),
  );
}
