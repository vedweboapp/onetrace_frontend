"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/core/utils/http.util";
import { createItem, updateItem } from "@/features/items/api/item.api";
import { fetchUnitTypesPage } from "@/features/unit-types/api/unit-type.api";
import { formatUnitTypeShortLabel } from "@/features/unit-types/utils/unit-type-display.util";
import { getUnitTypeId, resolveDefaultUnitTypeSelectValue } from "@/features/items/utils/item-unit-type.util";
import { getItemDimensionUnit, parseDimensionsInput } from "@/features/items/utils/item-dimensions-input.util";
import type { DimensionUnit, Item, ItemType, WeightUnit } from "@/features/items/types/item.types";
import { generateServiceItemSku, resolveItemType } from "@/features/items/utils/item-type.util";
import {
  parseItemNumber,
  resolveItemDefaultMarkup,
  suggestedItemSellPrice,
} from "@/features/items/utils/item-pricing.util";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { getApiFieldErrorMap } from "@/shared/form/report-form-api-error.util";
import { markApiErrorToasted } from "@/core/errors/api-error-toast.util";
import { routes } from "@/shared/config/routes";
import { buildEntityDetailHrefAfterSave } from "@/shared/utils/detail-from-list.util";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
import {
  AppButton,
  AppModal,
  CheckmarkSelect,
  DimensionsLwhInput,
  FieldErrorText,
  FieldGroup,
  FormFieldRow,
  FormSubsection,
  InputWithEndSelect,
  MoneyInput,
  NumericInput,
  surfaceInputClassName,
} from "@/shared/ui";
import { getItemVendorIds, itemVendorFallbackLabels, vendorIdsPayload } from "@/features/items/utils/item-vendors.util";
import {
  ItemSuppliersTable,
  vendorToSupplierOption,
  type ItemSupplierOption,
} from "@/features/items/components/item-suppliers-table";
import { fetchVendorsPage } from "@/features/vendors/api/vendor.api";

type Props = {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  item: Item | null;
  onSaved: () => void;
};

function numOrNull(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function unitTypeIdPayload(unitTypeValue: string): { unit_type?: number } {
  const id = numOrNull(unitTypeValue);
  if (id == null || id <= 0) return {};
  return { unit_type: id };
}

function dimensionsPayload(
  lengthRaw: string,
  widthRaw: string,
  heightRaw: string,
): { length?: number; width?: number; height?: number } {
  const lengthN = numOrNull(lengthRaw);
  const widthN = numOrNull(widthRaw);
  const heightN = numOrNull(heightRaw);

  // Backend expects `length`, `width`, `height` together.
  // If any is missing/invalid, send nothing.
  if (lengthN == null || widthN == null || heightN == null) return {};
  return { length: lengthN, width: widthN, height: heightN };
}

function weightPayload(valueRaw: string, unitRaw: WeightUnit): { weight?: number; weight_unit?: WeightUnit } {
  const value = numOrNull(valueRaw);
  if (value == null || value < 0) return {};
  return { weight: value, weight_unit: unitRaw };
}

export function ItemFormModal({ open, onClose, mode, item, onSaved }: Props) {
  const t = useTranslations("Dashboard.items.modal");
  const router = useRouter();

  const nameId = React.useId();
  const skuId = React.useId();
  const unitId = React.useId();
  const qtyId = React.useId();
  const costId = React.useId();
  const markupId = React.useId();
  const sellId = React.useId();

  const [name, setName] = React.useState(() => (mode === "edit" && item ? item.name : ""));
  const [itemType, setItemType] = React.useState<ItemType>(() =>
    mode === "edit" && item ? resolveItemType(item.item_type) : "goods",
  );
  const [sku, setSku] = React.useState(() => (mode === "edit" && item ? String(item.sku ?? "") : ""));
  const [qty, setQty] = React.useState(() => (mode === "edit" && item ? String(item.quantity ?? 0) : ""));
  const [cost, setCost] = React.useState(() => (mode === "edit" && item ? String(item.cost_price ?? 0) : ""));
  const [markup, setMarkup] = React.useState(() =>
    mode === "edit" && item ? String(resolveItemDefaultMarkup(item)) : "0",
  );
  const [markupType, setMarkupType] = React.useState<"percentage" | "fixed">("percentage");
  const [sell, setSell] = React.useState(() => (mode === "edit" && item ? String(item.selling_price ?? 0) : ""));
  const [installationHours, setInstallationHours] = React.useState(() =>
    mode === "edit" && item && item.installation_hours != null && String(item.installation_hours).trim() !== ""
      ? String(item.installation_hours)
      : "",
  );
  const isService = itemType === "service";

  const [unitType, setUnitType] = React.useState(() => (mode === "edit" && item ? String(getUnitTypeId(item.unit_type) ?? "") : ""));
  const [unitTypeOptions, setUnitTypeOptions] = React.useState<Array<{ value: string; label: string }>>([]);
  const [unitTypesError, setUnitTypesError] = React.useState<string | null>(null);

  const [length, setLength] = React.useState(() =>
    mode === "edit" && item ? (item.length != null ? String(item.length) : "") : "",
  );
  const [width, setWidth] = React.useState(() =>
    mode === "edit" && item ? (item.width != null ? String(item.width) : "") : "",
  );
  const [height, setHeight] = React.useState(() =>
    mode === "edit" && item ? (item.height != null ? String(item.height) : "") : "",
  );
  const [dimensionsUnit, setDimensionsUnit] = React.useState<DimensionUnit>(() =>
    mode === "edit" && item ? getItemDimensionUnit(item) : "cm",
  );
  const [weight, setWeight] = React.useState(() => (mode === "edit" && item ? (item.weight != null ? String(item.weight) : "") : ""));
  const [weightUnit, setWeightUnit] = React.useState<WeightUnit>(() =>
    mode === "edit" && item && (item.weight_unit === "g" || item.weight_unit === "lb")
      ? (item.weight_unit as WeightUnit)
      : "kg",
  );
  const [vendorIds, setVendorIds] = React.useState<string[]>(() =>
    mode === "edit" && item ? getItemVendorIds(item).map(String) : [],
  );
  const [vendorOptions, setVendorOptions] = React.useState<ItemSupplierOption[]>([]);
  const [vendorFallbackLabels, setVendorFallbackLabels] = React.useState<Record<string, string>>({});
  const [vendorsError, setVendorsError] = React.useState<string | null>(null);

  const [submitting, setSubmitting] = React.useState(false);
  const [touched, setTouched] = React.useState<{ name?: boolean; sku?: boolean }>({});
  const [serverErrors, setServerErrors] = React.useState<{ name?: string; sku?: string }>({});

  React.useEffect(() => {
    if (!open) return;
    if (mode === "edit" && item) {
      setName(item.name);
      setItemType(resolveItemType(item.item_type));
      setSku(String(item.sku ?? ""));
      setQty(String(item.quantity ?? 0));
      setCost(String(item.cost_price ?? 0));
      setMarkup(String(resolveItemDefaultMarkup(item)));
      setSell(String(item.selling_price ?? 0));
      setInstallationHours(
        item.installation_hours != null && String(item.installation_hours).trim() !== ""
          ? String(item.installation_hours)
          : "",
      );
      const unitId = getUnitTypeId(item.unit_type);
      setUnitType(unitId != null ? String(unitId) : "");
      setLength(item.length != null && String(item.length).trim() !== "" ? String(item.length) : "");
      setWidth(item.width != null && String(item.width).trim() !== "" ? String(item.width) : "");
      setHeight(item.height != null && String(item.height).trim() !== "" ? String(item.height) : "");
      setDimensionsUnit(getItemDimensionUnit(item));
      if (
        (item.length == null || item.width == null || item.height == null) &&
        typeof item.dimensions === "string" &&
        item.dimensions.trim()
      ) {
        const parsed = parseDimensionsInput(item.dimensions);
        setLength(parsed.length);
        setWidth(parsed.width);
        setHeight(parsed.height);
      }
      setWeight(item.weight != null && String(item.weight).trim() !== "" ? String(item.weight) : "");
      setWeightUnit(item.weight_unit === "g" || item.weight_unit === "lb" ? (item.weight_unit as WeightUnit) : "kg");
      setVendorIds(getItemVendorIds(item).map(String));
      setVendorFallbackLabels(itemVendorFallbackLabels(item));
    } else {
      setName("");
      setItemType("goods");
      setSku("");
      setQty("");
      setCost("");
      setMarkup("0");
      setSell("");
      setInstallationHours("");
      setUnitType("");
      setLength("");
      setWidth("");
      setHeight("");
      setWeight("");
      setWeightUnit("kg");
      setVendorIds([]);
      setVendorFallbackLabels({});
    }
    setTouched({});
  }, [open, mode, item]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setUnitTypesError(null);
      try {
        const { items: next } = await fetchUnitTypesPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          const options = next.map((row) => ({
            value: String(row.id),
            label: formatUnitTypeShortLabel(row),
          }));
          setUnitTypeOptions(options);
          setUnitType((prev) => resolveDefaultUnitTypeSelectValue(prev, options));
        }
      } catch {
        if (!cancelled) setUnitTypesError(t("unitTypesLoadError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      setVendorsError(null);
      try {
        const { items } = await fetchVendorsPage(1, 100, { is_active: true });
        if (!cancelled) {
          setVendorOptions(items.map(vendorToSupplierOption));
        }
      } catch {
        if (!cancelled) setVendorsError(t("vendorsLoadError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  function syncSellFromCostMarkup(
    nextCost: string,
    nextMarkup: string,
    nextType: "percentage" | "fixed" = markupType,
  ) {
    const costN = parseItemNumber(nextCost);
    const markupN = parseItemNumber(nextMarkup);
    if (nextType === "fixed") {
      const total = (Number.isFinite(costN) ? costN : 0) + (Number.isFinite(markupN) ? markupN : 0);
      setSell(String(Math.round(total * 100) / 100));
      return;
    }
    setSell(String(suggestedItemSellPrice(costN, markupN)));
  }

  const nameInvalid = Boolean(touched.name) && name.trim().length === 0;
  const skuInvalid = !isService && Boolean(touched.sku) && sku.trim().length === 0;
  const nameError = nameInvalid ? t("nameError") : serverErrors.name;
  const skuError = skuInvalid ? t("skuError") : serverErrors.sku;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ name: true, sku: true });
    setServerErrors({});

    const nameTrim = name.trim();
    if (!nameTrim) return;

    const skuTrim = isService ? sku.trim() || generateServiceItemSku(nameTrim) : sku.trim();
    if (!isService && !skuTrim) return;

    const qtyN = isService ? 0 : (numOrNull(qty) ?? 0);
    const costN = numOrNull(cost) ?? 0;
    const sellN = numOrNull(sell) ?? 0;
    const markupN = parseItemNumber(markup);
    if (qtyN < 0 || costN < 0 || sellN < 0 || markupN < 0) return;
    const effectiveMarkupPct =
      markupType === "fixed" && costN > 0
        ? Math.round((markupN / costN) * 100 * 100) / 100
        : markupN;

    const basePayload = {
      name: nameTrim,
      sku: skuTrim || generateServiceItemSku(nameTrim),
      item_type: itemType,
      quantity: qtyN,
      cost_price: costN,
      default_markup: effectiveMarkupPct,
      selling_price: sellN,
    };

    const goodsExtras = isService
      ? {}
      : (() => {
          const unitTypePayload = unitTypeIdPayload(unitType);
          const dimensionsFields = dimensionsPayload(length, width, height);
          const hasDimensions = Object.keys(dimensionsFields).length > 0;
          const dimensionsUnitPayload =
            !length.trim() && !width.trim() && !height.trim()
              ? { length: null, width: null, height: null, dimensions_unit: null }
              : hasDimensions
                ? { ...dimensionsFields, dimensions_unit: dimensionsUnit }
                : {};
          const weightFields = weightPayload(weight, weightUnit);
          const vendorsPayload = vendorIdsPayload(vendorIds);
          return {
            installation_hours: installationHours.trim() ? numOrNull(installationHours) : null,
            ...unitTypePayload,
            ...dimensionsUnitPayload,
            ...weightFields,
            ...vendorsPayload,
          };
        })();

    setSubmitting(true);
    try {
      if (mode === "edit" && item) {
        await updateItem(item.id, { ...basePayload, ...goodsExtras });
        toastSuccess(t("updatedToast"));
        onSaved();
        onClose();
        router.push(buildEntityDetailHrefAfterSave(routes.dashboard.items, item.id, routes.dashboard.items));
      } else {
        const created = await createItem({
          ...basePayload,
          is_composite: false,
          ...goodsExtras,
        });
        toastSuccess(t("createdToast"));
        onSaved();
        onClose();
        router.push(buildEntityDetailHrefAfterSave(routes.dashboard.items, created.id, routes.dashboard.items));
      }
    } catch (error) {
      const fieldErrors = getApiFieldErrorMap(error);
      if (fieldErrors.name || fieldErrors.sku) {
        setServerErrors({ name: fieldErrors.name, sku: fieldErrors.sku });
        markApiErrorToasted(error);
      } else {
        toastApiError(error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={() => (!submitting ? onClose() : undefined)}
      title={mode === "edit" ? t("editTitle") : t("createTitle")}
      size="lg"
      showCloseButton
      closeOnBackdrop={!submitting}
      isBusy={submitting}
      footer={
        <>
          <AppButton type="button" variant="secondary" size="sm" disabled={submitting} onClick={onClose}>
            {t("cancel")}
          </AppButton>
          <AppButton type="submit" form="item-form" variant="primary" size="sm" loading={submitting}>
            {mode === "edit" ? t("saveChanges") : t("save")}
          </AppButton>
        </>
      }
    >
      <form id="item-form" className="space-y-5" onSubmit={(e) => void submit(e)}>
        <FormFieldRow cols="2" from="md" className="gap-4">
          <FieldGroup label={t("name")} htmlFor={nameId} required className="md:col-span-2">
            <input
              id={nameId}
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => {
                setServerErrors((prev) => ({ ...prev, name: undefined }));
                setName(sanitizeTitleInput(e.target.value));
              }}
              onBlur={() => setTouched((p) => ({ ...p, name: true }))}
              disabled={submitting}
              placeholder={t("namePlaceholder")}
              className={cn(surfaceInputClassName, nameError && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
            />
            <FieldErrorText>{nameError}</FieldErrorText>
          </FieldGroup>
        </FormFieldRow>

        {!isService ? (
          <>
            <FormFieldRow cols="2" from="md" className="gap-4">
              <FieldGroup label={t("sku")} htmlFor={skuId} required>
                <input
                  id={skuId}
                  type="text"
                  autoComplete="off"
                  value={sku}
                  onChange={(e) => {
                    setServerErrors((prev) => ({ ...prev, sku: undefined }));
                    setSku(e.target.value);
                  }}
                  onBlur={() => setTouched((p) => ({ ...p, sku: true }))}
                  disabled={submitting}
                  placeholder={t("skuPlaceholder")}
                  className={cn(surfaceInputClassName, skuError && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
                />
                <FieldErrorText>{skuError}</FieldErrorText>
              </FieldGroup>
              <FieldGroup label={t("quantity")} htmlFor={qtyId}>
                <NumericInput id={qtyId} integer value={qty} onChange={setQty} disabled={submitting} />
              </FieldGroup>
            </FormFieldRow>
            <FormFieldRow cols="2" from="md" className="gap-4">
              <FieldGroup label={t("unitType")} htmlFor={unitId}>
                <CheckmarkSelect
                  id={unitId}
                  listLabel={t("unitType")}
                  buttonAriaLabel={t("unitType")}
                  options={unitTypeOptions}
                  value={unitType}
                  emptyLabel={t("unitTypePlaceholder")}
                  disabled={submitting || unitTypeOptions.length === 0}
                  portaled
                  searchable
                  clearable
                  className="w-full"
                  onChange={setUnitType}
                />
                {unitTypesError ? <p className="mt-1.5 text-sm text-amber-700 dark:text-amber-300">{unitTypesError}</p> : null}
              </FieldGroup>
            </FormFieldRow>
          </>
        ) : null}

        <FormFieldRow cols="2" from="md" className="gap-4">
          <FieldGroup label={t("costPrice")} htmlFor={costId} required>
            <MoneyInput
              id={costId}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={cost}
              onChange={(e) => {
                const next = e.target.value;
                setCost(next);
                syncSellFromCostMarkup(next, markup);
              }}
              disabled={submitting}
            />
          </FieldGroup>
          <FieldGroup label={t("markup")} htmlFor={markupId}>
            <div className="flex items-stretch">
              <select
                aria-label={`${t("markup")} type`}
                value={markupType}
                disabled={submitting}
                onChange={(e) => {
                  const nextType = e.target.value === "fixed" ? "fixed" : "percentage";
                  setMarkupType(nextType);
                  syncSellFromCostMarkup(cost, markup, nextType);
                }}
                className="h-9 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed</option>
              </select>
              <NumericInput
                id={markupId}
                value={markup}
                onChange={(next) => {
                  setMarkup(next);
                  syncSellFromCostMarkup(cost, next, markupType);
                }}
                disabled={submitting}
                className="rounded-l-none"
              />
            </div>
          </FieldGroup>
        </FormFieldRow>
        <FormFieldRow cols="2" from="md" className="gap-4">
          <FieldGroup label={t("sellingPrice")} htmlFor={sellId} required>
            <MoneyInput
              id={sellId}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={sell}
              onChange={(e) => setSell(e.target.value)}
              disabled={submitting}
            />
          </FieldGroup>
          {!isService ? (
            <FieldGroup label={t("installationHours")} htmlFor="modal-item-installation-hours">
              <NumericInput
                id="modal-item-installation-hours"
                maxDecimals={2}
                value={installationHours}
                onChange={setInstallationHours}
                placeholder={t("installationHoursPlaceholder")}
                disabled={submitting}
              />
            </FieldGroup>
          ) : null}
        </FormFieldRow>

        {!isService ? (
          <>
            {mode === "edit" ? (
              <div className="space-y-2">
                <ItemSuppliersTable
                  value={vendorIds}
                  onChange={setVendorIds}
                  options={vendorOptions}
                  fallbackLabels={vendorFallbackLabels}
                  disabled={submitting}
                  title={t("vendors")}
                  countLabel={t("vendorCount", { count: vendorIds.filter(Boolean).length })}
                  columnLabel={t("vendorColumn")}
                  typeColumnLabel={t("vendorTypeColumn")}
                  emailColumnLabel={t("vendorEmailColumn")}
                  phoneColumnLabel={t("vendorPhoneColumn")}
                  placeholder={t("vendorsPlaceholder")}
                  addLabel={t("addVendor")}
                  removeLabel={t("removeVendor")}
                />
                {vendorsError ? (
                  <p className="mt-1.5 text-sm text-amber-700 dark:text-amber-300">{vendorsError}</p>
                ) : null}
              </div>
            ) : null}

            <FormSubsection title={t("fulfilmentDetails")}>
              <FormFieldRow cols="2" from="md" className="gap-4">
                <FieldGroup label={t("dimensions")} htmlFor="modal-item-dimensions">
                  <DimensionsLwhInput
                    id="modal-item-dimensions"
                    length={length}
                    width={width}
                    height={height}
                    onChange={(next) => {
                      setLength(next.length);
                      setWidth(next.width);
                      setHeight(next.height);
                    }}
                    unit={dimensionsUnit}
                    onUnitChange={(v) => setDimensionsUnit((v as DimensionUnit) || "cm")}
                    unitAriaLabel={t("dimensionsUnit")}
                    lengthAriaLabel={t("dimensionsLength")}
                    widthAriaLabel={t("dimensionsWidth")}
                    heightAriaLabel={t("dimensionsHeight")}
                    disabled={submitting}
                  />
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{t("dimensionsHint")}</p>
                </FieldGroup>
                <FieldGroup label={t("weight")} htmlFor="modal-item-weight">
                  <InputWithEndSelect
                    inputId="modal-item-weight"
                    inputType="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    inputValue={weight}
                    onInputChange={setWeight}
                    disabled={submitting}
                    selectValue={weightUnit}
                    onSelectChange={(v) => setWeightUnit((v as WeightUnit) || "kg")}
                    selectOptions={[
                      { value: "kg", label: "kg" },
                      { value: "g", label: "g" },
                      { value: "lb", label: "lb" },
                    ]}
                    selectAriaLabel={t("weightUnit")}
                  />
                </FieldGroup>
              </FormFieldRow>
            </FormSubsection>
          </>
        ) : null}
      </form>
    </AppModal>
  );
}

