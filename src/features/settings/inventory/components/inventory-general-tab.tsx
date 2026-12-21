"use client";

import { useTranslations } from "next-intl";
import type { InventorySettings } from "../types/inventory-settings.types";
import {
  SettingsChoiceGroup,
  SettingsRow,
  SettingsSection,
  SettingsTabIntro,
  SettingsToggleRow,
} from "./inventory-settings-ui";

type Props = {
  value: InventorySettings;
  onChange: (patch: Partial<InventorySettings>) => void;
};

const DIMENSION_UNITS = ["cm", "mm", "m", "in", "ft"] as const;
const WEIGHT_UNITS = ["kg", "g", "lb"] as const;
const DECIMAL_PLACES = [0, 1, 2, 3, 4] as const;

export function InventoryGeneralTab({ value, onChange }: Props) {
  const t = useTranslations("Dashboard.inventorySettings.general");

  return (
    <div className="space-y-5">
      <SettingsTabIntro title={t("title")} description={t("description")} />

      <SettingsSection title={t("stockSection")} description={t("stockSectionHint")}>
        <SettingsToggleRow
          label={t("enableStockTracking")}
          hint={t("enableStockTrackingHint")}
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
          label={t("allowNegativeStock")}
          hint={t("allowNegativeStockHint")}
          checked={value.allow_negative_stock}
          disabled={!value.enable_stock_tracking}
          onChange={(next) => onChange({ allow_negative_stock: next })}
        />
        <SettingsToggleRow
          label={t("notifyReorder")}
          hint={t("notifyReorderHint")}
          checked={value.notify_reorder_level}
          disabled={!value.enable_stock_tracking}
          onChange={(next) => onChange({ notify_reorder_level: next })}
        />
      </SettingsSection>

      <SettingsSection title={t("unitsSection")} description={t("unitsSectionHint")}>
        <SettingsRow label={t("dimensionUnit")}>
          <SettingsChoiceGroup
            value={value.default_dimension_unit}
            options={DIMENSION_UNITS.map((u) => ({ value: u, label: u }))}
            onChange={(u) => onChange({ default_dimension_unit: u })}
          />
        </SettingsRow>
        <SettingsRow label={t("weightUnit")}>
          <SettingsChoiceGroup
            value={value.default_weight_unit}
            options={WEIGHT_UNITS.map((u) => ({ value: u, label: u }))}
            onChange={(u) => onChange({ default_weight_unit: u })}
          />
        </SettingsRow>
        <SettingsRow
          label={t("quantityDecimals")}
          hint={t("quantityDecimalsHint", { sample: (1234).toFixed(value.quantity_decimal_places) })}
        >
          <SettingsChoiceGroup
            value={value.quantity_decimal_places}
            options={DECIMAL_PLACES.map((n) => ({ value: n, label: String(n) }))}
            onChange={(n) => onChange({ quantity_decimal_places: n })}
          />
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
