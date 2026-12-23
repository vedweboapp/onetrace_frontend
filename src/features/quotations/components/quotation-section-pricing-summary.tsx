"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type {
  QuotationDraftLine,
  QuotationDraftServiceLine,
} from "@/features/quotations/types/quotation-draft.types";
import { draftSectionPricingSummary } from "@/features/quotations/utils/quotation-draft-compute.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { cn } from "@/core/utils/http.util";

type SectionLike = {
  services?: QuotationDraftServiceLine[];
  section_pins?: QuotationDraftLine[];
  plots?: Array<{ pins: QuotationDraftLine[] }>;
};

function SummaryPair({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="font-medium tabular-nums text-slate-900 dark:text-slate-100">{value}</span>
    </div>
  );
}

/** Cost / markup columns with a grey Sub-total / VAT / Total box (Billable tab footer). */
export function QuotationBillableSummary({ section, locale }: { section: SectionLike; locale: "en" | "es" }) {
  const t = useTranslations("Dashboard.quotations.draft");
  const s = draftSectionPricingSummary(section);
  const money = (n: number) => formatMoneyDisplay(n, locale);
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-[13px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
          {t("billableSummaryTitle")}
        </h3>
      </div>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="grid gap-x-10 gap-y-2 sm:grid-cols-2">
          <div className="w-full divide-y divide-slate-100 sm:w-56 dark:divide-slate-800">
            <SummaryPair label={t("summaryMaterialCost")} value={money(s.materialCost)} />
            <SummaryPair label={t("summaryLabourCost")} value={money(s.labourCost)} />
          </div>
          <div className="w-full divide-y divide-slate-100 sm:w-56 dark:divide-slate-800">
            <SummaryPair label={t("summaryMaterialMarkup")} value={money(s.materialMarkup)} />
            <SummaryPair label={t("summaryLabourMarkup")} value={money(s.labourMarkup)} />
          </div>
        </div>
        <div className="w-full rounded-xl border border-slate-200/80 bg-slate-50/90 p-4 lg:w-[22rem] lg:shrink-0 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="font-semibold text-slate-900 dark:text-slate-100">{t("summarySubTotal")}</span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {money(s.subTotal)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600 dark:text-slate-300">Discount</span>
              <span className="tabular-nums text-slate-700 dark:text-slate-200">
                {s.discountTotal > 0 ? `- ${money(s.discountTotal)}` : money(0)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-600 dark:text-slate-300">{t("summaryVat")}</span>
              <span className="tabular-nums text-slate-700 dark:text-slate-200">{money(s.vat)}</span>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-3 dark:border-slate-700">
              <span className="text-base font-bold text-slate-900 dark:text-slate-50">{t("summaryTotal")}</span>
              <span className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-50">
                {money(s.total)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Cost / markup / VAT / P&L price card for the section Summary tab. */
export function QuotationSectionPriceSummary({ section, locale }: { section: SectionLike; locale: "en" | "es" }) {
  const t = useTranslations("Dashboard.quotations.draft");
  const s = draftSectionPricingSummary(section);
  const money = (n: number) => formatMoneyDisplay(n, locale);

  const breakdown: Array<{ label: string; value: string; strong?: boolean; shaded?: boolean }> = [
    { label: t("summaryMaterialCost"), value: money(s.materialCost) },
    { label: t("summaryLabourCost"), value: money(s.labourCost) },
    { label: t("summaryMaterialMarkup"), value: money(s.materialMarkup) },
    { label: t("summaryLabourMarkup"), value: money(s.labourMarkup) },
    { label: t("summarySubTotal"), value: money(s.subTotal), shaded: true },
    { label: "Discount", value: s.discountTotal > 0 ? `- ${money(s.discountTotal)}` : money(0), shaded: true },
    { label: t("summaryVat"), value: money(s.vat), shaded: true },
    { label: t("summaryTotal"), value: money(s.total), shaded: true, strong: true },
    { label: t("summaryGrossProfit"), value: money(s.grossProfit) },
    { label: t("summaryGrossMargin"), value: `${s.grossMargin.toFixed(2)}%` },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-400">
        <span>{t("summaryItem")}</span>
        <span>{t("summaryEstimate")}</span>
      </div>
      <dl className="divide-y divide-slate-100 dark:divide-slate-800">
        {breakdown.map((row) => (
          <div
            key={row.label}
            className={cn(
              "flex items-center justify-between px-4 py-2.5 text-[13px]",
              row.shaded && "bg-slate-50 dark:bg-slate-900/50",
            )}
          >
            <dt className={cn("text-slate-600 dark:text-slate-300", row.strong && "font-semibold text-slate-900 dark:text-slate-100")}>
              {row.label}
            </dt>
            <dd className={cn("tabular-nums text-slate-900 dark:text-slate-100", row.strong && "font-bold")}>
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
