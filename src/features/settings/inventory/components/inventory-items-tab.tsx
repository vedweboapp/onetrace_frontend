"use client";

import * as React from "react";
import { Info, Lock, ScanBarcode } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { BARCODE_FORMATS, INVENTORY_UNIQUE_FIELDS } from "../api/inventory-settings.api";
import type { InventorySettings, InventoryUniqueField } from "../types/inventory-settings.types";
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
  sku: "SKU-10024",
  upc: "036000291452",
  ean: "4006381333931",
  mpn: "MPN-77X21",
  isbn: "9780306406157",
};

const NUMERIC_ONLY_FORMATS = new Set(["ean13", "upca"]);
const NUMERIC_FIELDS = new Set<InventoryUniqueField>(["upc", "ean", "isbn"]);

export function InventoryItemsTab({ value, onChange, barcodeError }: Props) {
  const t = useTranslations("Dashboard.inventorySettings.items");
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
    const field = value.barcode_field ?? (isUnique("sku") ? "sku" : value.unique_fields[0] ?? "sku");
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
                    className={cn(isBarcode && "bg-[color:var(--dash-accent)]/[0.04]")}
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-800 dark:text-slate-100">{t(`fields.${field}`)}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{t(`fieldHints.${field}`)}</p>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center justify-center gap-1.5">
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
                        <label
                          className={cn(
                            "inline-flex items-center gap-2 rounded-md px-2 py-1 text-xs font-medium",
                            value.enable_barcode
                              ? "cursor-pointer text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-900"
                              : "cursor-not-allowed text-slate-400 dark:text-slate-600",
                          )}
                        >
                          <input
                            type="radio"
                            name="inventory-barcode-field"
                            className="size-4 accent-[color:var(--dash-accent)]"
                            checked={isBarcode}
                            disabled={!value.enable_barcode}
                            onChange={() => pickBarcodeField(field)}
                          />
                          {isBarcode ? (
                            <span className="inline-flex items-center gap-1 text-[color:var(--dash-accent)]">
                              <ScanBarcode className="size-3.5" aria-hidden />
                              {t("barcodeSelected")}
                            </span>
                          ) : (
                            t("useForBarcode")
                          )}
                        </label>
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
    </div>
  );
}
