"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { fetchGroup } from "@/features/groups/api/group.api";
import { DetailEntityLink, DetailRelatedSection, DetailSystemMetadataSection } from "@/shared/components/entity";
import { InstallationTypeChip } from "@/features/installation-types/components/installation-type-chip";
import { ItemMediaGallery } from "@/features/items/components/item-media-upload-card";
import type { Item } from "@/features/items/types/item.types";
import { fetchItem, fetchItemsPage, updateItem } from "@/features/items/api/item.api";
import { InlineEditCell } from "@/shared/components/layout/inline-edit-cell";
import { getInstallationTypeId, resolveInstallationTypeChipData } from "@/features/items/utils/item-installation-type.util";
import { getUnitTypeId, resolveUnitTypeShortLabel } from "@/features/items/utils/item-unit-type.util";
import { fetchUnitTypesPage } from "@/features/unit-types/api/unit-type.api";
import { formatUnitTypeShortLabel } from "@/features/unit-types/utils/unit-type-display.util";
import { fetchInstallationTypesPage } from "@/features/installation-types/api/installation-type.api";
import type { UnitType } from "@/features/unit-types/types/unit-type.types";
import {
  hasItemAttachment,
  resolveItemAttachmentLabel,
  resolveItemAttachmentUrl,
} from "@/features/items/utils/item-attachment-display.util";
import { routes } from "@/shared/config/routes";
import { DetailEditableField } from "@/shared/components/layout/detail-editable-field";
import { DetailMultiValue, DetailMultiValueItem } from "@/shared/components/layout/detail-multi-value";
import {
  DetailLinkedTable,
  DetailLinkedTableRow,
  DetailLinkedTableTd,
  detailLinkedTableCellClassName,
} from "@/shared/components/layout/detail-linked-table";
import {
  DetailMetricCard,
  DetailMetricsGrid,
  DetailPagePadding,
  DetailPanelCard,
  DetailStatusMetric,
  detailPageStackClassName,
} from "@/shared/components/layout/detail-metric-card";
import { useDetailPatch } from "@/shared/hooks/use-entity-detail-screen";
import { parseOrgMoneyInput, parseOrgMoneyOrNull } from "@/shared/money/format-money.util";
import { getOrgCurrencySettings } from "@/shared/money/org-currency.store";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { useOrgNumber } from "@/shared/number/use-org-number";
import { Boxes, Paperclip, Truck } from "lucide-react";
import { fetchVendorsPage } from "@/features/vendors/api/vendor.api";
import type { Vendor } from "@/features/vendors/types/vendor.types";
import { getVendorTypeRows } from "@/features/vendors/utils/vendor-nested-fields.util";
import { VendorTypeChipGroup } from "@/features/vendor-types/components/vendor-type-chip";
import {
  CheckmarkSelect,
  LineItemsAddBar,
  LineItemsAddButton,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
} from "@/shared/ui";
import { getItemDimensionUnit } from "@/features/items/utils/item-dimensions-input.util";
import { getItemVendorIds, itemVendorRows, vendorIdsPayload } from "@/features/items/utils/item-vendors.util";
import { DimensionsLwhInput, InputWithEndSelect } from "@/shared/ui";
import type { DimensionUnit, InstallationCostType, WeightUnit } from "@/features/items/types/item.types";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import {
  parseItemNumber,
  resolveItemDefaultMarkup,
  suggestedItemSellPrice,
} from "@/features/items/utils/item-pricing.util";

function installationCostTypeLabel(
  value: InstallationCostType | string | null | undefined,
  t: (key: "installationCostFixed" | "installationCostRate") => string,
): string {
  return value === "rate_per_hr" ? t("installationCostRate") : t("installationCostFixed");
}

function formatQuantityWithUnit(quantity: Item["quantity"], unitLabel: string, formatted: string): string {
  if (quantity == null) return "—";
  if (unitLabel !== "—") return `${formatted} ${unitLabel}`;
  return formatted;
}

function formatValueWithUnit(value: string | number | null | undefined, unit: string | null | undefined): string {
  const raw = value == null ? "" : String(value).trim();
  if (!raw) return "—";
  const suffix = unit?.trim();
  return suffix ? `${raw} ${suffix}` : raw;
}

function parseRequiredNumber(next: string): number {
  const n = Number(String(next).trim());
  if (!Number.isFinite(n)) {
    throw new Error("Invalid number");
  }
  return n;
}

function parseRequiredMoney(next: string): number {
  const n = parseOrgMoneyInput(next, getOrgCurrencySettings());
  if (!Number.isFinite(n)) {
    throw new Error("Invalid number");
  }
  return n;
}

function packFieldParts(...parts: string[]): string {
  return parts.join("\t");
}

function unpackFieldParts(raw: string, count: number): string[] {
  const parts = raw.split("\t");
  while (parts.length < count) parts.push("");
  return parts.slice(0, count);
}

function labourChargeDisplay(
  type: unknown,
  value: unknown,
  money: (v: string | number | null | undefined) => string,
): string {
  if (value == null || String(value).trim() === "") return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return type === "fixed" ? money(n) : `${n}%`;
}

function parseOptionalNumber(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function ItemDetailBody({
  detail,
  dateFmt,
  onSaved,
}: {
  detail: Item;
  dateFmt: Intl.DateTimeFormat;
  /** Refresh detail after a successful quick-edit PATCH. */
  onSaved?: () => void;
}) {
  const t = useTranslations("Dashboard.items");
  const tMeta = useTranslations("Dashboard.common.detail");
  const tActions = useTranslations("Dashboard.common.actions");
  const tStatus = useTranslations("Dashboard.clients.status");
  const { formatMoneyValue: moneyDisplay } = useOrgCurrency();
  const { formatQuantity } = useOrgNumber();
  const [childItemsById, setChildItemsById] = React.useState<Map<number, Item>>(new Map());
  const [groupName, setGroupName] = React.useState<string | null>(null);
  const [unitTypesById, setUnitTypesById] = React.useState<Record<number, Pick<UnitType, "id" | "name" | "short_form">>>({});
  const [unitTypeOptions, setUnitTypeOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [installationTypeOptions, setInstallationTypeOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [vendorOptions, setVendorOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [vendorLabelById, setVendorLabelById] = React.useState<Record<number, string>>({});
  const [vendorById, setVendorById] = React.useState<Record<number, Vendor>>({});
  const [supplierDraftOpen, setSupplierDraftOpen] = React.useState(false);
  const [savingSupplier, setSavingSupplier] = React.useState(false);

  const itemType = resolveItemType(detail.item_type);
  const isService = itemType === "service";
  const groupId = typeof detail.group === "number" && Number.isFinite(detail.group) && detail.group > 0 ? detail.group : null;
  const installationTypeChip = resolveInstallationTypeChipData(detail.installation_type);
  const unitTypeId = getUnitTypeId(detail.unit_type);
  const installationTypeId = getInstallationTypeId(detail.installation_type);
  const unitTypeLabel = resolveUnitTypeShortLabel(detail.unit_type, unitTypesById);
  const vendorRows = itemVendorRows(detail, vendorLabelById);
  const vendorIds = getItemVendorIds(detail);
  const components = React.useMemo(() => detail.components ?? [], [detail.components]);
  const componentIdsKey = components.map((c) => c.child_item).join(",");
  const attachments = detail.is_composite
    ? (detail.attachments ?? []).filter(hasItemAttachment)
    : [];
  const installationCostValue = moneyDisplay(detail.installation_cost);
  const hasInstallationCost =
    !isService &&
    detail.is_composite &&
    (installationCostValue !== "—" || Boolean(detail.installation_cost_type?.trim()));
  const installationHoursRaw =
    detail.installation_hours != null && String(detail.installation_hours).trim() !== ""
      ? String(detail.installation_hours).trim()
      : null;
  const patchField = useDetailPatch(
    (body: Parameters<typeof updateItem>[1]) => updateItem(detail.id, body),
    { success: t("modal.updatedToast"), error: t("loadError") },
    onSaved,
  );

  React.useEffect(() => {
    if (!detail.is_composite || components.length === 0) {
      setChildItemsById(new Map());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchItemsPage(1, 20, { isComposite: false, dropdown: true });
        if (cancelled) return;
        const byId = new Map(items.map((it) => [it.id, it]));
        const missing = [...new Set(components.map((c) => c.child_item))].filter((id) => !byId.has(id));
        const fetched = await Promise.allSettled(missing.map((id) => fetchItem(id)));
        if (cancelled) return;
        for (const res of fetched) {
          if (res.status === "fulfilled") byId.set(res.value.id, res.value);
        }
        setChildItemsById(byId);
      } catch {
        if (!cancelled) setChildItemsById(new Map());
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the component set changes
  }, [detail.id, detail.is_composite, componentIdsKey]);

  const saveComponentQuantity = React.useCallback(
    (childItem: number, quantity: number) =>
      patchField({
        components: components.map((c) => ({
          ...(c.id != null ? { id: c.id } : {}),
          child_item: c.child_item,
          quantity: c.child_item === childItem ? quantity : c.quantity,
        })),
      }),
    [components, patchField],
  );

  React.useEffect(() => {
    if (!groupId) {
      setGroupName(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const group = await fetchGroup(groupId);
        if (!cancelled) setGroupName(group.name?.trim() || null);
      } catch {
        if (!cancelled) setGroupName(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [groupId]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchUnitTypesPage(1, 20, { is_active: true, dropdown: true });
        if (cancelled) return;
        setUnitTypesById(
          Object.fromEntries(items.map((u) => [u.id, { id: u.id, name: u.name, short_form: u.short_form }])),
        );
        setUnitTypeOptions(items.map((u) => ({ value: String(u.id), label: formatUnitTypeShortLabel(u) })));
      } catch {
        if (!cancelled) {
          setUnitTypesById({});
          setUnitTypeOptions([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detail.id]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchVendorsPage(1, 100, { is_active: true });
        if (cancelled) return;
        const labels: Record<number, string> = {};
        const byId: Record<number, Vendor> = {};
        const options: { value: string; label: string }[] = [];
        for (const row of items) {
          labels[row.id] = row.name;
          byId[row.id] = row;
          options.push({ value: String(row.id), label: row.name });
        }
        setVendorLabelById(labels);
        setVendorById(byId);
        setVendorOptions(options);
      } catch {
        if (!cancelled) {
          setVendorLabelById({});
          setVendorById({});
          setVendorOptions([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detail.id]);

  React.useEffect(() => {
    if (!detail.is_composite) {
      setInstallationTypeOptions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchInstallationTypesPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          setInstallationTypeOptions(
            items.map((row) => ({
              value: String(row.id),
              label: row.installation_type?.trim() || `#${row.id}`,
            })),
          );
        }
      } catch {
        if (!cancelled) setInstallationTypeOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detail.id, detail.is_composite]);

  return (
    <DetailPagePadding>
      <div className={detailPageStackClassName}>
        <DetailPanelCard title={t("detail.sectionOverview")}>
          <DetailMetricsGrid>
            {typeof detail.is_active === "boolean" ? (
              <DetailStatusMetric
                label="Status"
                isActive={detail.is_active}
                activeLabel={tStatus("active")}
                inactiveLabel={tStatus("inactive")}
              />
            ) : null}
            {!detail.is_composite ? (
              <DetailMetricCard label={t("detail.itemType")}>
                <span>{itemType === "service" ? t("detail.itemTypeService") : t("detail.itemTypeGoods")}</span>
              </DetailMetricCard>
            ) : null}
            {!isService ? (
              <>
                <DetailEditableField
                  label={t("detail.sku")}
                  value={detail.sku ?? ""}
                  kind="text"
                  required
                  requiredMessage={t("modal.skuError")}
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ sku: next.trim() })}
                >
                  <span className="font-mono">{detail.sku?.trim() ? detail.sku : null}</span>
                </DetailEditableField>
                <DetailEditableField
                  label="UPC"
                  value={detail.upc ?? ""}
                  kind="text"
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ upc: next.trim() || null })}
                >
                  <span className="font-mono">{detail.upc?.trim() ? detail.upc : null}</span>
                </DetailEditableField>
                {detail.purchase_tax_code != null ? (
                  <DetailMetricCard label="Purchase Tax Code">
                    <span>
                      {typeof detail.purchase_tax_code === "object"
                        ? [
                            detail.purchase_tax_code.code,
                            detail.purchase_tax_code.name,
                            detail.purchase_tax_code.rate != null ? `(${detail.purchase_tax_code.rate}%)` : null,
                          ]
                            .filter(Boolean)
                            .join(" ")
                        : `#${detail.purchase_tax_code}`}
                    </span>
                  </DetailMetricCard>
                ) : null}
                {detail.sales_tax_code != null ? (
                  <DetailMetricCard label="Sales Tax Code">
                    <span>
                      {typeof detail.sales_tax_code === "object"
                        ? [
                            detail.sales_tax_code.code,
                            detail.sales_tax_code.name,
                            detail.sales_tax_code.rate != null ? `(${detail.sales_tax_code.rate}%)` : null,
                          ]
                            .filter(Boolean)
                            .join(" ")
                        : `#${detail.sales_tax_code}`}
                    </span>
                  </DetailMetricCard>
                ) : null}
                <DetailEditableField
                  label={t("detail.quantity")}
                  value={detail.quantity != null ? String(detail.quantity) : ""}
                  kind="text"
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ quantity: parseRequiredNumber(next) })}
                >
                  <span className="tabular-nums">
                    {unitTypeLabel !== "—"
                      ? formatQuantityWithUnit(detail.quantity, unitTypeLabel, formatQuantity(detail.quantity))
                      : formatQuantity(detail.quantity)}
                  </span>
                </DetailEditableField>
                {unitTypeOptions.length > 0 ? (
                  <DetailEditableField
                    label={t("detail.unitType")}
                    value={unitTypeId != null ? String(unitTypeId) : ""}
                    kind="select"
                    options={unitTypeOptions}
                    editAriaLabel={tActions("edit")}
                    onSave={(next) => patchField({ unit_type: Number(next) })}
                  >
                    <span>{unitTypeLabel !== "—" ? unitTypeLabel : null}</span>
                  </DetailEditableField>
                ) : unitTypeLabel !== "—" ? (
                  <DetailMetricCard label={t("detail.unitType")}>
                    <span>{unitTypeLabel}</span>
                  </DetailMetricCard>
                ) : null}
                {!detail.is_composite ? (
                  <DetailEditableField
                    label={t("detail.reorder")}
                    value={detail.reorder_quantity != null ? String(detail.reorder_quantity) : ""}
                    kind="text"
                    editAriaLabel={tActions("edit")}
                    onSave={(next) => patchField({ reorder_quantity: parseRequiredNumber(next) })}
                  >
                    <span className="tabular-nums">{formatQuantity(detail.reorder_quantity)}</span>
                  </DetailEditableField>
                ) : null}
              </>
            ) : null}
            {isService ? (
              <>
                {detail.labour_rate != null ? (
                  <DetailMetricCard label="Labour Rate">
                    <span>
                      {typeof detail.labour_rate === "object"
                        ? [
                            detail.labour_rate.name?.trim(),
                            detail.labour_rate.rate != null
                              ? `${moneyDisplay(detail.labour_rate.rate)}${detail.labour_rate.rate_unit === "fixed" ? "" : " / hr"}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || `#${detail.labour_rate.id}`
                        : `#${detail.labour_rate}`}
                    </span>
                  </DetailMetricCard>
                ) : null}
                <DetailMetricCard label="Base Pay Per Hour">
                  <span className="tabular-nums">{moneyDisplay(detail.base_pay_per_hour ?? detail.cost_price)}</span>
                </DetailMetricCard>
                <DetailMetricCard label="Benefit Cost Per Hour">
                  <span className="tabular-nums">
                    {labourChargeDisplay(detail.benefit_cost_per_hour_type, detail.benefit_cost_per_hour, moneyDisplay)}
                  </span>
                </DetailMetricCard>
                <DetailMetricCard label="Margin Cost Per Hour">
                  <span className="tabular-nums">
                    {labourChargeDisplay(detail.margin_cost_per_hour_type, detail.margin_cost_per_hour, moneyDisplay)}
                  </span>
                </DetailMetricCard>
                <DetailMetricCard label="Other Charges Per Hour">
                  <span className="tabular-nums">
                    {labourChargeDisplay(detail.other_charges_per_hour_type, detail.other_charges_per_hour, moneyDisplay)}
                  </span>
                </DetailMetricCard>
                <DetailMetricCard label="Client Charge Per Hour">
                  <span className="tabular-nums font-medium">
                    {moneyDisplay(detail.client_charge_per_hour ?? detail.selling_price)}
                  </span>
                </DetailMetricCard>
                <DetailEditableField
                  label={t("detail.installationHours")}
                  value={installationHoursRaw ?? ""}
                  kind="text"
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ installation_hours: parseRequiredNumber(next) })}
                >
                  <span className="tabular-nums">{installationHoursRaw ?? "—"}</span>
                </DetailEditableField>
              </>
            ) : (
              <>
            <DetailEditableField
              label={t("detail.cost")}
              value={detail.cost_price != null ? String(detail.cost_price) : ""}
              kind="money"
              required
              requiredMessage={t("modal.costPriceError")}
              editAriaLabel={tActions("edit")}
              onSave={async (next) => {
                const cost = parseRequiredMoney(next);
                if (detail.is_composite) {
                  return patchField({ cost_price: cost });
                }
                const markup = resolveItemDefaultMarkup(detail);
                return patchField({
                  cost_price: cost,
                  selling_price: suggestedItemSellPrice(cost, markup),
                });
              }}
            >
              <span className="tabular-nums">{moneyDisplay(detail.cost_price)}</span>
            </DetailEditableField>
            {!detail.is_composite ? (
              <DetailEditableField
                label={t("detail.markup")}
                value={String(resolveItemDefaultMarkup(detail))}
                kind="text"
                editAriaLabel={tActions("edit")}
                onSave={async (next) => {
                  const markup = parseItemNumber(next);
                  const cost = parseItemNumber(detail.cost_price);
                  return patchField({
                    default_markup: markup,
                    selling_price: suggestedItemSellPrice(cost, markup),
                  });
                }}
              >
                <span className="tabular-nums">{resolveItemDefaultMarkup(detail)}</span>
              </DetailEditableField>
            ) : null}
            <DetailEditableField
              label={t("detail.sell")}
              value={detail.selling_price != null ? String(detail.selling_price) : ""}
              kind="money"
              required
              requiredMessage={t("modal.sellingPriceError")}
              editAriaLabel={tActions("edit")}
              onSave={(next) => patchField({ selling_price: parseRequiredMoney(next) })}
            >
              <span className="tabular-nums">{moneyDisplay(detail.selling_price)}</span>
            </DetailEditableField>
              </>
            )}
            {!isService ? (
              <>
                {!detail.is_composite ? (
                  <DetailEditableField
                    label={t("detail.vendors")}
                    kind="multiselect"
                    values={vendorIds.map(String)}
                    options={vendorOptions}
                    selectSearchable
                    editAriaLabel={tActions("edit")}
                    empty="—"
                    onSaveValues={(next) => patchField(vendorIdsPayload(next))}
                  >
                    <DetailMultiValue>
                      {vendorRows.map((row) => (
                        <DetailMultiValueItem
                          key={row.id}
                          href={`${routes.dashboard.vendors}/${row.id}`}
                          title={row.label}
                        >
                          {row.label}
                        </DetailMultiValueItem>
                      ))}
                    </DetailMultiValue>
                  </DetailEditableField>
                ) : null}
                {installationTypeChip && installationTypeOptions.length > 0 ? (
                  <DetailEditableField
                    label={t("detail.installationType")}
                    value={installationTypeId != null ? String(installationTypeId) : ""}
                    kind="select"
                    options={installationTypeOptions}
                    editAriaLabel={tActions("edit")}
                    onSave={(next) => patchField({ installation_type: Number(next) })}
                  >
                    <InstallationTypeChip row={installationTypeChip} />
                  </DetailEditableField>
                ) : installationTypeChip ? (
                  <DetailMetricCard label={t("detail.installationType")}>
                    <InstallationTypeChip row={installationTypeChip} />
                  </DetailMetricCard>
                ) : null}
                <DetailEditableField
                  label={t("detail.installationHours")}
                  value={installationHoursRaw ?? ""}
                  kind="text"
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ installation_hours: parseRequiredNumber(next) })}
                >
                  <span className="tabular-nums">{installationHoursRaw ?? "—"}</span>
                </DetailEditableField>
                <DetailEditableField
                  label={t("detail.dimensions")}
                  value={packFieldParts(
                    detail.length != null ? String(detail.length) : "",
                    detail.width != null ? String(detail.width) : "",
                    detail.height != null ? String(detail.height) : "",
                    getItemDimensionUnit(detail),
                  )}
                  kind="text"
                  empty="—"
                  editAriaLabel={tActions("edit")}
                  renderEditor={({ draft, setDraft, saving }) => {
                    const [length = "", width = "", height = "", unit = "cm"] = unpackFieldParts(draft, 4);
                    return (
                      <DimensionsLwhInput
                        id="item-detail-dimensions"
                        length={length}
                        width={width}
                        height={height}
                        onChange={(next) => setDraft(packFieldParts(next.length, next.width, next.height, unit))}
                        unit={unit}
                        onUnitChange={(v) => setDraft(packFieldParts(length, width, height, v))}
                        unitAriaLabel={t("detail.dimensions")}
                        lengthAriaLabel={t("detail.dimensions")}
                        widthAriaLabel={t("detail.dimensions")}
                        heightAriaLabel={t("detail.dimensions")}
                        disabled={saving}
                      />
                    );
                  }}
                  onSave={(next) => {
                    const [lengthRaw = "", widthRaw = "", heightRaw = "", unitRaw = "cm"] = unpackFieldParts(next, 4);
                    const lengthN = parseOptionalNumber(lengthRaw);
                    const widthN = parseOptionalNumber(widthRaw);
                    const heightN = parseOptionalNumber(heightRaw);
                    const unit = (["cm", "mm", "m", "in", "ft"].includes(unitRaw) ? unitRaw : "cm") as DimensionUnit;
                    return patchField({
                      length: lengthN,
                      width: widthN,
                      height: heightN,
                      dimensions_unit: lengthN != null && widthN != null && heightN != null ? unit : null,
                    });
                  }}
                >
                  {detail.length != null || detail.width != null || detail.height != null ? (
                    <span>
                      {[
                        detail.length != null && String(detail.length).trim() !== "" ? String(detail.length) : null,
                        detail.width != null && String(detail.width).trim() !== "" ? String(detail.width) : null,
                        detail.height != null && String(detail.height).trim() !== "" ? String(detail.height) : null,
                      ]
                        .filter(Boolean)
                        .join(" x ")}
                      {detail.dimension_unit || detail.dimensions_unit
                        ? ` ${getItemDimensionUnit(detail)}`
                        : ""}
                    </span>
                  ) : null}
                </DetailEditableField>
                <DetailEditableField
                  label={t("detail.weight")}
                  value={packFieldParts(
                    detail.weight != null ? String(detail.weight) : "",
                    detail.weight_unit === "g" || detail.weight_unit === "lb" ? detail.weight_unit : "kg",
                  )}
                  kind="text"
                  empty="—"
                  editAriaLabel={tActions("edit")}
                  renderEditor={({ draft, setDraft, saving }) => {
                    const [weightRaw = "", unitRaw = "kg"] = unpackFieldParts(draft, 2);
                    const unit: WeightUnit = unitRaw === "g" || unitRaw === "lb" ? unitRaw : "kg";
                    return (
                      <InputWithEndSelect
                        inputId="item-detail-weight"
                        inputType="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        inputValue={weightRaw}
                        onInputChange={(v) => setDraft(packFieldParts(v, unit))}
                        disabled={saving}
                        selectValue={unit}
                        onSelectChange={(v) =>
                          setDraft(packFieldParts(weightRaw, v === "g" || v === "lb" ? v : "kg"))
                        }
                        selectOptions={[
                          { value: "kg", label: "kg" },
                          { value: "g", label: "g" },
                          { value: "lb", label: "lb" },
                        ]}
                        selectAriaLabel={t("detail.weight")}
                      />
                    );
                  }}
                  onSave={(next) => {
                    const [weightRaw = "", unitRaw = "kg"] = unpackFieldParts(next, 2);
                    const weightN = parseOptionalNumber(weightRaw);
                    const unit: WeightUnit = unitRaw === "g" || unitRaw === "lb" ? unitRaw : "kg";
                    return patchField({
                      weight: weightN ?? undefined,
                      weight_unit: weightN != null ? unit : undefined,
                    });
                  }}
                >
                  {detail.weight != null && String(detail.weight).trim() !== "" ? (
                    <span className="tabular-nums">{formatValueWithUnit(detail.weight, detail.weight_unit)}</span>
                  ) : null}
                </DetailEditableField>
                {groupId ? (
                  <DetailMetricCard label={t("detail.group")}>
                    <DetailEntityLink
                      href={`${routes.dashboard.groups}/${groupId}`}
                      className="font-semibold text-blue-600 underline-offset-2 hover:underline"
                    >
                      {groupName ?? "—"}
                    </DetailEntityLink>
                  </DetailMetricCard>
                ) : null}
              </>
            ) : null}
          </DetailMetricsGrid>
          </DetailPanelCard>

        {detail.front_view || detail.rear_view || (Array.isArray(detail.other_images) && detail.other_images.length > 0) ? (
          <DetailPanelCard title="Images">
            <ItemMediaGallery
              frontView={detail.front_view}
              rearView={detail.rear_view}
              otherImages={detail.other_images}
            />
          </DetailPanelCard>
        ) : null}

        {!isService && !detail.is_composite ? (
          <DetailRelatedSection id="suppliers" title={t("detail.vendors")} icon={Truck} count={vendorRows.length}>
            <div className="overflow-hidden rounded-lg border border-slate-200/80 dark:border-slate-800">
              <LineItemsTable
                columns={[
                  { id: "supplier", header: t("modal.vendorColumn"), width: "w-[32%]" },
                  { id: "type", header: t("modal.vendorTypeColumn"), width: "w-[22%]" },
                  { id: "email", header: t("modal.vendorEmailColumn"), width: "w-[24%]" },
                  { id: "phone", header: t("modal.vendorPhoneColumn"), width: "w-[18%]" },
                ]}
                removable
                minWidth="min-w-[540px]"
              >
                {vendorRows.map((row) => {
                  const full = vendorById[row.id];
                  const typeRows = full ? getVendorTypeRows(full) : [];
                  return (
                    <LineItemsRow key={row.id}>
                      <LineItemsCell>
                        <DetailEntityLink
                          href={`${routes.dashboard.vendors}/${row.id}`}
                          className="font-medium text-[color:var(--dash-accent,#2563eb)] hover:underline"
                        >
                          {row.label}
                        </DetailEntityLink>
                      </LineItemsCell>
                      <LineItemsCell>
                        {typeRows.length > 0 ? (
                          <VendorTypeChipGroup rows={typeRows} maxVisible={2} />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </LineItemsCell>
                      <LineItemsCell className="truncate text-slate-600 dark:text-slate-400">
                        {full?.email?.trim() || "—"}
                      </LineItemsCell>
                      <LineItemsCell className="truncate tabular-nums text-slate-600 dark:text-slate-400">
                        {full?.phone?.trim() || "—"}
                      </LineItemsCell>
                      <LineItemsRemoveCell
                        label={t("modal.removeVendor")}
                        disabled={savingSupplier}
                        onRemove={() => {
                          setSavingSupplier(true);
                          const nextIds = vendorIds.filter((id) => id !== row.id).map(String);
                          void patchField(vendorIdsPayload(nextIds)).finally(() => setSavingSupplier(false));
                        }}
                      />
                    </LineItemsRow>
                  );
                })}
                {supplierDraftOpen ? (
                  <LineItemsRow key="draft-supplier">
                    <LineItemsCell>
                      <CheckmarkSelect
                        listLabel={t("modal.vendorColumn")}
                        buttonAriaLabel={t("modal.vendorColumn")}
                        value=""
                        onChange={(pickedId) => {
                          if (!pickedId) return;
                          setSavingSupplier(true);
                          const nextIds = [...vendorIds.map(String), pickedId];
                          void patchField(vendorIdsPayload(nextIds))
                            .then(() => setSupplierDraftOpen(false))
                            .finally(() => setSavingSupplier(false));
                        }}
                        options={vendorOptions.filter((opt) => !vendorIds.includes(Number(opt.value)))}
                        emptyLabel={t("modal.vendorsPlaceholder")}
                        disabled={savingSupplier}
                        portaled
                        searchable
                        className="w-full"
                      />
                    </LineItemsCell>
                    <LineItemsCell className="text-slate-400">—</LineItemsCell>
                    <LineItemsCell className="text-slate-400">—</LineItemsCell>
                    <LineItemsCell className="text-slate-400">—</LineItemsCell>
                    <LineItemsRemoveCell
                      label={tActions("cancel")}
                      disabled={savingSupplier}
                      onRemove={() => setSupplierDraftOpen(false)}
                    />
                  </LineItemsRow>
                ) : null}
              </LineItemsTable>
              <LineItemsAddBar>
                <LineItemsAddButton
                  disabled={savingSupplier || supplierDraftOpen}
                  onClick={() => setSupplierDraftOpen(true)}
                >
                  {t("modal.addVendor")}
                </LineItemsAddButton>
              </LineItemsAddBar>
            </div>
          </DetailRelatedSection>
        ) : null}

        {!isService && detail.is_composite ? (
          <DetailPanelCard title={t("detail.sectionAttachments")}>
            {attachments.length > 0 ? (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950">
                {attachments.map((row, index) => {
                  const href = resolveItemAttachmentUrl(row);
                  const label = resolveItemAttachmentLabel(row);
                  return (
                    <li
                      key={row.id ?? `${label}-${index}`}
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm"
                    >
                      <Paperclip className="size-4 shrink-0 text-slate-400" aria-hidden />
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 flex-1 truncate font-medium text-[color:var(--dash-accent,#2563eb)] underline-offset-2 hover:underline"
                        >
                          {label}
                        </a>
                      ) : (
                        <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-100">{label}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-slate-200/90 bg-slate-50/40 px-3.5 py-3 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-400">
                <Paperclip className="size-4 shrink-0 text-slate-400" aria-hidden />
                <span>{t("detail.noAttachments")}</span>
              </div>
            )}
          </DetailPanelCard>
        ) : null}

        {!isService && detail.is_composite ? (
          <DetailRelatedSection
            id="components"
            title={t("detail.sectionComponents")}
            icon={Boxes}
            count={components.length}
          >
            {components.length > 0 ? (
              <DetailLinkedTable
                rowNumberHeader={t("detail.colNo")}
                columns={[
                  { id: "item", header: t("detail.componentItem"), widthClass: "w-[30%]" },
                  { id: "cost", header: t("detail.cost"), narrow: true, align: "right", widthClass: "w-[15%]" },
                  { id: "sell", header: t("detail.sell"), narrow: true, align: "right", widthClass: "w-[15%]" },
                  { id: "markup", header: t("detail.componentMarkup"), narrow: true, align: "right", widthClass: "w-[12%]" },
                  { id: "qty", header: t("detail.componentQty"), narrow: true, align: "right", widthClass: "w-[10%]" },
                  { id: "hours", header: t("detail.componentInstallHours"), narrow: true, align: "right", widthClass: "w-[12%]" },
                ]}
              >
                {components.map((component, index) => {
                  const child = childItemsById.get(component.child_item);
                  const isLabourChild = child?.item_type === "service";
                  return (
                    <DetailLinkedTableRow key={`${component.child_item}-${index}`} index={index}>
                      <DetailLinkedTableTd
                        className={detailLinkedTableCellClassName({
                          cellClassName: "font-medium text-slate-900 dark:text-slate-100",
                        })}
                      >
                        <DetailEntityLink
                          href={`${routes.dashboard.items}/${component.child_item}`}
                          className="block truncate text-blue-600 underline-offset-2 hover:underline"
                        >
                          {child?.name ?? "—"}
                        </DetailEntityLink>
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({ align: "right", narrow: true, cellClassName: "tabular-nums" })}
                      >
                        {moneyDisplay(child?.cost_price)}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({ align: "right", narrow: true, cellClassName: "tabular-nums" })}
                      >
                        {moneyDisplay(child?.selling_price)}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({ align: "right", narrow: true, cellClassName: "tabular-nums" })}
                      >
                        {child ? `${resolveItemDefaultMarkup(child)}%` : "—"}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({ align: "right", narrow: true, cellClassName: "tabular-nums" })}
                      >
                        {isLabourChild ? (
                          "—"
                        ) : (
                          <InlineEditCell
                            value={String(component.quantity)}
                            editLabel={t("detail.componentQty")}
                            inputMode="numeric"
                            align="right"
                            normalize={(raw) => raw.replace(/[^0-9]/g, "")}
                            validate={(next) => Number.parseInt(next, 10) > 0}
                            onSave={(next) => saveComponentQuantity(component.child_item, Number.parseInt(next, 10))}
                          />
                        )}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({ align: "right", narrow: true, cellClassName: "tabular-nums" })}
                      >
                        {isLabourChild ? (
                          <InlineEditCell
                            value={String(component.quantity)}
                            editLabel={t("detail.componentInstallHours")}
                            inputMode="decimal"
                            align="right"
                            normalize={(raw) => raw.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1")}
                            validate={(next) => Number(next) > 0}
                            onSave={(next) => saveComponentQuantity(component.child_item, Number(next))}
                          />
                        ) : child && parseItemNumber(child.installation_hours) > 0 ? (
                          parseItemNumber(child.installation_hours)
                        ) : (
                          "—"
                        )}
                      </DetailLinkedTableTd>
                    </DetailLinkedTableRow>
                  );
                })}
              </DetailLinkedTable>
            ) : (
              <p className="text-sm font-normal text-slate-500 dark:text-slate-400">{t("detail.noComponents")}</p>
            )}
          </DetailRelatedSection>
        ) : null}

        <DetailSystemMetadataSection
          createdAt={detail.created_at}
          modifiedAt={detail.modified_at}
          dateFmt={dateFmt}
          createdBy={detail.created_by}
          modifiedBy={detail.modified_by}
          labels={{
            sectionTitle: tMeta("systemMetadata"),
            createdAt: t("detail.createdAt"),
            updatedAt: t("detail.updatedAt"),
            createdBy: t("detail.createdBy"),
            modifiedBy: tMeta("modifiedBy"),
            notModifiedYet: tMeta("notModifiedYet"),
          }}
        />
      </div>
    </DetailPagePadding>
  );
}
