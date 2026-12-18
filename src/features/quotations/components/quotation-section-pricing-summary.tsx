"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type {
  QuotationDraftLine,
  QuotationDraftServiceLine,
} from "@/features/quotations/types/quotation-draft.types";
import {
  draftPinTotal,
  draftSectionPricingSummary,
  draftServiceLineTotal,
} from "@/features/quotations/utils/quotation-draft-compute.util";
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
        <p className="text-xs text-slate-500 dark:text-slate-400">{t("billableSummaryHint")}</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1fr_minmax(16rem,22rem)]">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <SummaryPair label={t("summaryMaterialCost")} value={money(s.materialCost)} />
          <SummaryPair label={t("summaryLabourCost")} value={money(s.labourCost)} />
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          <SummaryPair label={t("summaryMaterialMarkup")} value={money(s.materialMarkup)} />
          <SummaryPair label={t("summaryLabourMarkup")} value={money(s.labourMarkup)} />
        </div>
        <div className="rounded-lg bg-slate-100 px-4 py-2 dark:bg-slate-900">
          <SummaryPair label={t("summarySubTotal")} value={money(s.subTotal)} />
          <SummaryPair label={t("summaryVat")} value={money(s.vat)} />
          <div className="mt-1 flex items-center justify-between gap-4 border-t border-slate-200 pt-2 text-sm dark:border-slate-700">
            <span className="font-semibold text-slate-900 dark:text-slate-100">{t("summaryTotal")}</span>
            <span className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-50">{money(s.total)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Line list + cost / markup / VAT / P&L table for the section Summary tab. */
export function QuotationSectionPriceSummary({ section, locale }: { section: SectionLike; locale: "en" | "es" }) {
  const t = useTranslations("Dashboard.quotations.draft");
  const s = draftSectionPricingSummary(section);
  const money = (n: number) => formatMoneyDisplay(n, locale);
  const services = section.services ?? [];
  const pins = [...(section.section_pins ?? []), ...(section.plots ?? []).flatMap((p) => p.pins)];

  const th = "px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";
  const td = "px-3 py-2 text-[13px] text-slate-700 dark:text-slate-200";

  const breakdown: Array<{ label: string; value: string; strong?: boolean; shaded?: boolean }> = [
    { label: t("summaryMaterialCost"), value: money(s.materialCost) },
    { label: t("summaryLabourCost"), value: money(s.labourCost) },
    { label: t("summaryMaterialMarkup"), value: money(s.materialMarkup) },
    { label: t("summaryLabourMarkup"), value: money(s.labourMarkup) },
    { label: t("summarySubTotal"), value: money(s.subTotal), shaded: true },
    { label: t("summaryVat"), value: money(s.vat), shaded: true },
    { label: t("summaryTotal"), value: money(s.total), shaded: true, strong: true },
    { label: t("summaryGrossProfit"), value: money(s.grossProfit) },
    { label: t("summaryGrossMargin"), value: `${s.grossMargin.toFixed(2)}%` },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950">
      <table className="w-full table-fixed border-collapse text-sm">
        <colgroup>
          <col />
          <col className="w-24" />
          <col className="w-28" />
          <col className="w-28" />
        </colgroup>
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900/70">
            <th className={cn(th, "text-left")}>{t("partsLabourColDescription")}</th>
            <th className={cn(th, "text-right")}>{t("qty")}</th>
            <th className={cn(th, "text-right")}>{t("partsLabourColSellPrice")}</th>
            <th className={cn(th, "text-right")}>{t("lineTotal")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {services.map((svc) => (
            <tr key={svc.id}>
              <td className={cn(td, "truncate font-medium")}>{svc.item_name || "—"}</td>
              <td className={cn(td, "text-right tabular-nums")}>
                {t("serviceHoursShort", { hours: svc.time_hours ?? 0 })}
              </td>
              <td className={cn(td, "text-right tabular-nums")}>{money(svc.selling_price)}</td>
              <td className={cn(td, "text-right tabular-nums")}>{money(draftServiceLineTotal(svc))}</td>
            </tr>
          ))}
          {pins.map((pin) => (
            <tr key={pin.id}>
              <td className={cn(td, "truncate font-medium")}>{pin.name || "—"}</td>
              <td className={cn(td, "text-right tabular-nums")}>{pin.quantity}</td>
              <td className={cn(td, "text-right tabular-nums")}>{money(pin.selling_price)}</td>
              <td className={cn(td, "text-right tabular-nums")}>{money(draftPinTotal(pin))}</td>
            </tr>
          ))}
          {services.length === 0 && pins.length === 0 ? (
            <tr>
              <td colSpan={4} className={cn(td, "text-slate-500")}>
                {t("summaryNoLines")}
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <div className="border-t border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
          <span>{t("summaryItem")}</span>
          <span>{t("summaryEstimate")}</span>
        </div>
        <dl className="divide-y divide-slate-100 dark:divide-slate-800">
          {breakdown.map((row) => (
            <div
              key={row.label}
              className={cn(
                "flex items-center justify-between px-3 py-2 text-[13px]",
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
    </div>
  );
}
