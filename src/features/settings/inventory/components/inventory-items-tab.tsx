"use client";

import * as React from "react";
import { Info, Lock, ScanBarcode } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { BARCODE_FORMATS, INVENTORY_UNIQUE_FIELDS } from "../api/inventory-settings.api";
import type { InventorySettings, InventoryUniqueField } from "../types/inventory-settings.types";
import { BarcodeTemplatesSection } from "./barcode-templates-section";
import {
  BarcodePreview,
  SettingsChoiceGroup,
  SettingsRow,
  SettingsSection,
  SettingsSwitch,
  SettingsTabIntro,
  SettingsToggleRow,
} from "./inventory-settings-ui";

type Props = {
  value: InventorySettings;
  onChange: (patch: Partial<InventorySettings>) => void;
  barcodeError?: string | null;
};

const SAMPLE_VALUES: Record<InventoryUniqueField, string> = {
  name: "STEEL-BOLT",
  id: "10024",
  sku: "SKU-10024",
  upc: "012345678905",
};

const DIMENSION_UNITS = ["cm", "mm", "m", "in", "ft"] as const;
const WEIGHT_UNITS = ["kg", "g", "lb"] as const;
const DECIMAL_PLACES = [0, 1, 2, 3, 4] as const;

const NUMERIC_ONLY_FORMATS = new Set(["ean13", "upca"]);
const NUMERIC_FIELDS = new Set<InventoryUniqueField>(["id", "upc"]);

export function InventoryItemsTab({ value, onChange, barcodeError }: Props) {
  const t = useTranslations("Dashboard.inventorySettings.items");
  const tg = useTranslations("Dashboard.inventorySettings.general");
  const [autoMarkedField, setAutoMarkedField] = React.useState<InventoryUniqueField | null>(null);

  const isUnique = (f: InventoryUniqueField) => value.unique_fields.includes(f);

  function toggleUnique(field: InventoryUniqueField, next: boolean) {
    if (!next && value.enable_barcode && value.barcode_field === field) return;
    const set = new Set(value.unique_fields);
    if (next) set.add(field);
    else set.delete(field);
    onChange({ unique_fields: INVENTORY_UNIQUE_FIELDS.filter((f) => set.has(f)) });
    if (autoMarkedField === field) setAutoMarkedField(null);
  }

  function pickBarcodeField(field: InventoryUniqueField) {
    if (!value.enable_barcode) return;
    if (!isUnique(field)) {
      onChange({
        barcode_field: field,
        unique_fields: INVENTORY_UNIQUE_FIELDS.filter((f) => f === field || value.unique_fields.includes(f)),
      });
      setAutoMarkedField(field);
      return;
    }
    onChange({ barcode_field: field });
    setAutoMarkedField(null);
  }

  function toggleBarcode(next: boolean) {
    if (!next) {
      onChange({ enable_barcode: false });
      setAutoMarkedField(null);
      return;
    }
    const field = value.barcode_field ?? (isUnique("sku") ? "sku" : value.unique_fields[0] ?? "name");
    onChange({
      enable_barcode: true,
      barcode_field: field,
      unique_fields: INVENTORY_UNIQUE_FIELDS.filter((f) => f === field || value.unique_fields.includes(f)),
    });
  }

  const barcodeField = value.enable_barcode ? value.barcode_field : null;
  const formatMismatch =
    barcodeField != null && NUMERIC_ONLY_FORMATS.has(value.barcode_format) && !NUMERIC_FIELDS.has(barcodeField);

  return (
    <div className="space-y-5">
      <SettingsTabIntro title={t("title")} description={t("description")} />

      <SettingsSection title={t("barcodeSection")} description={t("barcodeSectionHint")}>
        <SettingsToggleRow
          label={t("enableBarcode")}
          hint={t("enableBarcodeHint")}
          checked={value.enable_barcode}
          onChange={toggleBarcode}
        />
        {value.enable_barcode ? (
          <SettingsRow label={t("barcodeFormat")} hint={t("barcodeFormatHint")}>
            <SettingsChoiceGroup
              value={value.barcode_format}
              options={BARCODE_FORMATS.map((f) => ({ value: f, label: t(`formats.${f}`) }))}
              onChange={(f) => onChange({ barcode_format: f })}
            />
            {formatMismatch ? (
              <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                <Info className="mt-px size-3.5 shrink-0" aria-hidden />
                {t("formatNumericWarning", { field: t(`fields.${barcodeField}`) })}
              </p>
            ) : null}
          </SettingsRow>
        ) : null}
      </SettingsSection>

      {value.enable_barcode ? <BarcodeTemplatesSection /> : null}

      <SettingsSection title={t("fieldsSection")} description={t("fieldsSectionHint")}>
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
                <th className="px-5 py-2.5 font-medium">{t("colField")}</th>
                <th className="w-36 px-3 py-2.5 text-center font-medium">{t("colUnique")}</th>
                <th className="w-40 px-5 py-2.5 text-center font-medium">{t("colBarcode")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {INVENTORY_UNIQUE_FIELDS.map((field) => {
                const unique = isUnique(field);
                const isBarcode = barcodeField === field;
                const lockedUnique = isBarcode;
                return (
                  <tr
                    key={field}
                    className={cn(
                      "group transition-colors",
                      isBarcode
                        ? "bg-[color:var(--dash-accent)]/[0.04]"
                        : "hover:bg-slate-50/80 dark:hover:bg-slate-900/50",
                    )}
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-800 dark:text-slate-100">{t(`fields.${field}`)}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t(`fieldHints.${field}`)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <div
                        className={cn(
                          "flex items-center justify-center gap-1.5 transition-opacity",
                          !unique && "opacity-60 group-hover:opacity-100 focus-within:opacity-100",
                        )}
                      >
                        <SettingsSwitch
                          checked={unique}
                          disabled={lockedUnique}
                          onChange={(next) => toggleUnique(field, next)}
                          ariaLabel={t("uniqueAria", { field: t(`fields.${field}`) })}
                        />
                        {lockedUnique ? (
                          <span title={t("lockedByBarcode")} className="text-slate-400">
                            <Lock className="size-3.5" aria-label={t("lockedByBarcode")} />
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-center">
                        {isBarcode ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--dash-accent)]/10 px-2.5 py-1 text-xs font-medium text-[color:var(--dash-accent)]">
                            <ScanBarcode className="size-3.5" aria-hidden />
                            {t("barcodeSelected")}
                          </span>
                        ) : value.enable_barcode ? (
                          <button
                            type="button"
                            onClick={() => pickBarcodeField(field)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 opacity-0 transition group-hover:opacity-100 hover:border-[color:var(--dash-accent)]/40 hover:text-[color:var(--dash-accent)] focus-visible:opacity-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            <ScanBarcode className="size-3.5" aria-hidden />
                            {t("useForBarcode")}
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400 dark:text-slate-600">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {autoMarkedField ? (
          <p className="flex items-start gap-1.5 py-3 text-xs text-[color:var(--dash-accent)]">
            <Info className="mt-px size-3.5 shrink-0" aria-hidden />
            {t("autoMarkedUnique", { field: t(`fields.${autoMarkedField}`) })}
          </p>
        ) : null}
        {barcodeError ? (
          <p className="py-3 text-xs font-medium text-red-600 dark:text-red-400">{barcodeError}</p>
        ) : null}
        {!value.enable_barcode ? (
          <p className="flex items-start gap-1.5 py-3 text-xs text-slate-500 dark:text-slate-400">
            <Info className="mt-px size-3.5 shrink-0" aria-hidden />
            {t("barcodeDisabledNote")}
          </p>
        ) : null}
      </SettingsSection>

      {barcodeField ? (
        <SettingsSection title={t("previewSection")} description={t("previewSectionHint")}>
          <div className="flex flex-wrap items-center gap-6 py-5">
            <div className="rounded-lg border border-dashed border-slate-300 bg-white px-6 py-4 dark:border-slate-700 dark:bg-slate-950">
              <BarcodePreview value={SAMPLE_VALUES[barcodeField]} format={value.barcode_format} />
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              <dt className="text-slate-500 dark:text-slate-400">{t("previewField")}</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">{t(`fields.${barcodeField}`)}</dd>
              <dt className="text-slate-500 dark:text-slate-400">{t("previewFormat")}</dt>
              <dd className="font-medium text-slate-800 dark:text-slate-100">
                {t(`formats.${value.barcode_format}`)}
              </dd>
              <dt className="text-slate-500 dark:text-slate-400">{t("previewSample")}</dt>
              <dd className="font-mono text-slate-800 dark:text-slate-100">{SAMPLE_VALUES[barcodeField]}</dd>
            </dl>
          </div>
        </SettingsSection>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-2">
        <SettingsSection title={tg("stockSection")} description={tg("stockSectionHint")}>
          <SettingsToggleRow
            label={tg("enableStockTracking")}
            hint={tg("enableStockTrackingHint")}
            checked={value.enable_stock_tracking}
            onChange={(next) =>
              onChange(
                next
                  ? { enable_stock_tracking: true }
                  : { enable_stock_tracking: false, allow_negative_stock: false, notify_reorder_level: false },
              )
            }
          />
          <SettingsToggleRow
            label={tg("allowNegativeStock")}
            hint={tg("allowNegativeStockHint")}
            checked={value.allow_negative_stock}
            disabled={!value.enable_stock_tracking}
            onChange={(next) => onChange({ allow_negative_stock: next })}
          />
          <SettingsToggleRow
            label={tg("notifyReorder")}
            hint={tg("notifyReorderHint")}
            checked={value.notify_reorder_level}
            disabled={!value.enable_stock_tracking}
            onChange={(next) => onChange({ notify_reorder_level: next })}
          />
        </SettingsSection>

        <SettingsSection title={tg("unitsSection")} description={tg("unitsSectionHint")}>
          <SettingsRow label={tg("dimensionUnit")}>
            <SettingsChoiceGroup
              value={value.default_dimension_unit}
              options={DIMENSION_UNITS.map((u) => ({ value: u, label: u }))}
              onChange={(u) => onChange({ default_dimension_unit: u })}
            />
          </SettingsRow>
          <SettingsRow label={tg("weightUnit")}>
            <SettingsChoiceGroup
              value={value.default_weight_unit}
              options={WEIGHT_UNITS.map((u) => ({ value: u, label: u }))}
              onChange={(u) => onChange({ default_weight_unit: u })}
            />
          </SettingsRow>
          <SettingsRow
            label={tg("quantityDecimals")}
            hint={tg("quantityDecimalsHint", { sample: (1234).toFixed(value.quantity_decimal_places) })}
          >
            <SettingsChoiceGroup
              value={value.quantity_decimal_places}
              options={DECIMAL_PLACES.map((n) => ({ value: n, label: String(n) }))}
              onChange={(n) => onChange({ quantity_decimal_places: n })}
            />
          </SettingsRow>
        </SettingsSection>
      </div>
    </div>
  );
}
