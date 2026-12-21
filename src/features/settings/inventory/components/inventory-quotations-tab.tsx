"use client";

import * as React from "react";
import { ArrowRight } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { CheckmarkSelect, surfaceInputClassName, type CheckmarkSelectOption } from "@/shared/ui";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { fetchLabourRatesPage } from "../api/inventory-settings.api";
import type { InventorySettings, LabourRate } from "../types/inventory-settings.types";
import { SettingsRow, SettingsSection, SettingsTabIntro } from "./inventory-settings-ui";

type Props = {
  value: InventorySettings;
  onChange: (patch: Partial<InventorySettings>) => void;
  onManageLabourRates: () => void;
  labourRatesNonce: number;
};

const PREFIX_MAX = 10;

export function InventoryQuotationsTab({ value, onChange, onManageLabourRates, labourRatesNonce }: Props) {
  const t = useTranslations("Dashboard.inventorySettings.quotations");
  const tRates = useTranslations("Dashboard.inventorySettings.labourRates");
  const { formatMoneyValue } = useOrgCurrency();
  const [rates, setRates] = React.useState<LabourRate[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    fetchLabourRatesPage(1, 100, { is_active: true, dropdown: true })
      .then((res) => {
        if (!cancelled) setRates(res.items);
      })
      .catch(() => {
        if (!cancelled) setRates([]);
      });
    return () => {
      cancelled = true;
    };
  }, [labourRatesNonce]);

  const rateOptions = React.useMemo<CheckmarkSelectOption[]>(
    () =>
      rates.map((r) => ({
        value: String(r.id),
        label: `${r.name} · ${formatMoneyValue(r.rate)} ${tRates(`unitsShort.${r.rate_unit === "per_day" || r.rate_unit === "fixed" ? r.rate_unit : "per_hour"}`)}`,
      })),
    [rates, formatMoneyValue, tRates],
  );

  const prefixPreview = `${value.quote_prefix || ""}00001`;

  return (
    <div className="space-y-5">
      <SettingsTabIntro title={t("title")} description={t("description")} />

      <SettingsSection title={t("numberingSection")} description={t("numberingSectionHint")}>
        <SettingsRow
          label={t("prefix")}
          htmlFor="inv-quote-prefix"
          hint={
            <>
              {t("prefixPreview")}{" "}
              <span className="font-mono font-medium text-slate-700 dark:text-slate-200">{prefixPreview}</span>
            </>
          }
        >
          <input
            id="inv-quote-prefix"
            value={value.quote_prefix}
            maxLength={PREFIX_MAX}
            onChange={(e) => onChange({ quote_prefix: e.target.value.replace(/\s/g, "").toUpperCase() })}
            className={cn(surfaceInputClassName, "max-w-[12rem] font-mono uppercase")}
            autoComplete="off"
          />
        </SettingsRow>
        <SettingsRow label={t("validity")} hint={t("validityHint")} htmlFor="inv-quote-validity">
          <div className="relative max-w-[12rem]">
            <input
              id="inv-quote-validity"
              type="number"
              min={1}
              max={365}
              value={value.quote_validity_days}
              onChange={(e) => onChange({ quote_validity_days: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
              className={cn(surfaceInputClassName, "pr-12")}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
              {t("days")}
            </span>
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title={t("pricingSection")} description={t("pricingSectionHint")}>
        <SettingsRow label={t("defaultMarkup")} hint={t("defaultMarkupHint")} htmlFor="inv-quote-markup">
          <div className="relative max-w-[12rem]">
            <input
              id="inv-quote-markup"
              type="number"
              min={0}
              step="0.01"
              value={value.default_markup_percent}
              onChange={(e) => onChange({ default_markup_percent: Math.max(0, Number(e.target.value) || 0) })}
              className={cn(surfaceInputClassName, "pr-8")}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
              %
            </span>
          </div>
        </SettingsRow>
        <SettingsRow
          label={t("defaultLabourRate")}
          hint={
            <button
              type="button"
              onClick={onManageLabourRates}
              className="inline-flex items-center gap-1 font-medium text-[color:var(--dash-accent)] hover:underline"
            >
              {t("manageLabourRates")}
              <ArrowRight className="size-3" aria-hidden />
            </button>
          }
        >
          <div className="max-w-sm">
            <CheckmarkSelect
              options={rateOptions}
              value={value.default_labour_rate != null ? String(value.default_labour_rate) : ""}
              onChange={(v) => onChange({ default_labour_rate: v ? Number(v) : null })}
              emptyLabel={t("noLabourRate")}
              listLabel={t("defaultLabourRate")}
              listEmptyLabel={t("noLabourRatesYet")}
              clearable
              clearAriaLabel={t("clearLabourRate")}
              onAdd={onManageLabourRates}
              addLabel={t("manageLabourRates")}
              addAriaLabel={t("manageLabourRates")}
            />
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection title={t("termsSection")} description={t("termsSectionHint")}>
        <div className="py-4">
          <textarea
            id="inv-quote-terms"
            aria-label={t("termsSection")}
            value={value.quote_terms}
            rows={6}
            placeholder={t("termsPlaceholder")}
            onChange={(e) => onChange({ quote_terms: e.target.value })}
            className={cn(surfaceInputClassName, "h-auto min-h-[8rem] resize-y py-2 leading-relaxed")}
          />
        </div>
      </SettingsSection>
    </div>
  );
}
