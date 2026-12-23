"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { fetchLabourRate, fetchLabourRatesPage } from "@/features/settings/inventory/api/inventory-settings.api";
import { fetchTaxesPage } from "@/features/taxes/api/tax.api";
import type { Tax } from "@/features/taxes/types/tax.types";
import { TaxCodeFormModal } from "@/features/taxes/components/tax-code-form-modal";
import { LabourRateFormModal } from "@/features/settings/inventory/components/labour-rate-form-modal";
import {
  ItemMediaUploadCard,
  createEmptyItemMediaDraft,
  extractOtherImageUrls,
  type ItemMediaDraft,
} from "@/features/items/components/item-media-upload-card";
import type { LabourRate } from "@/features/settings/inventory/types/inventory-settings.types";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/navigation";
import { useFormBackUrl } from "@/shared/hooks/use-entity-detail-back";
import { cn } from "@/core/utils/http.util";
import { createItem, fetchItem, updateItem } from "@/features/items/api/item.api";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import {
  DuplicateEntryFieldError,
  getApiFieldErrorMap,
  useDuplicateEntryConflict,
} from "@/shared/form";
import { markApiErrorToasted } from "@/core/errors/api-error-toast.util";
import type { ItemCreatePayload, LabourItemWritePayload } from "@/features/items/types/item.types";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import { routes } from "@/shared/config/routes";
import { useQuickCreate, useSettingsQuickAdd } from "@/shared/hooks/use-quick-create";
import { useQuickCreateReturn } from "@/shared/hooks/use-quick-create-return";
import {
  hrefAfterEntityCreate,
  QUICK_CREATE_ITEM_TYPE_PARAM,
  QUICK_CREATE_SELECT_TARGET_PARAM,
} from "@/shared/utils/quick-create-navigation.util";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
import type { CheckmarkSelectOption, InputWithEndSelectOption } from "@/shared/ui";
import {
  AppButton,
  CheckmarkSelect,
  DimensionsLwhInput,
  FieldErrorText,
  FieldGroup,
  FormFieldRow,
  FormSubsection,
  InputWithEndSelect,
  MoneyInput,
  NumericInput,
  SurfaceShell,
  surfaceInputClassName,
  dashboardPageSurfaceClassName,
} from "@/shared/ui";
import { fetchUnitTypesPage } from "@/features/unit-types/api/unit-type.api";
import { UnitTypeFormModal } from "@/features/unit-types/components/unit-type-form-modal";
import type { UnitType } from "@/features/unit-types/types/unit-type.types";
import { formatUnitTypeShortLabel } from "@/features/unit-types/utils/unit-type-display.util";
import { getUnitTypeId, resolveDefaultUnitTypeSelectValue } from "@/features/items/utils/item-unit-type.util";
import { getItemDimensionUnit, parseDimensionsInput } from "@/features/items/utils/item-dimensions-input.util";
import { getItemVendorIds, itemVendorFallbackLabels, vendorIdsPayload } from "@/features/items/utils/item-vendors.util";
import {
  ItemSuppliersTable,
  pickSupplierIntoRows,
  vendorToSupplierOption,
  type ItemSupplierOption,
} from "@/features/items/components/item-suppliers-table";
import { fetchVendorsPage } from "@/features/vendors/api/vendor.api";
import type { DimensionUnit, ItemType, WeightUnit } from "@/features/items/types/item.types";
import { generateServiceItemSku, resolveItemType } from "@/features/items/utils/item-type.util";
import {
  parseItemNumber,
  resolveItemDefaultMarkup,
  suggestedItemSellPrice,
} from "@/features/items/utils/item-pricing.util";

type Props = {
  mode: "create" | "edit";
  itemId?: number;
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
  if (lengthN == null || widthN == null || heightN == null) return {};
  return { length: lengthN, width: widthN, height: heightN };
}

function weightPayload(valueRaw: string, unitRaw: WeightUnit): { weight?: number; weight_unit?: WeightUnit } {
  const value = numOrNull(valueRaw);
  if (value == null || value < 0) return {};
  return { weight: value, weight_unit: unitRaw };
}

export function ItemFormScreen({ mode, itemId }: Props) {
  const t = useTranslations("Dashboard.items");
  const tModal = useTranslations("Dashboard.items.modal");
  const tQuick = useTranslations("Dashboard.quickCreate");
  const router = useRouter();
  const searchParams = useSearchParams();
  const safeBack = useFormBackUrl("items", routes.dashboard.items);
  const isEdit = mode === "edit";

  const nameId = React.useId();
  const skuId = React.useId();
  const unitId = React.useId();
  const qtyId = React.useId();
  const costId = React.useId();
  const markupId = React.useId();
  const sellId = React.useId();

  const [name, setName] = React.useState("");
  const [itemType, setItemType] = React.useState<ItemType>(() => {
    if (isEdit) return "goods";
    return resolveItemType(searchParams.get(QUICK_CREATE_ITEM_TYPE_PARAM));
  });

  React.useEffect(() => {
    if (isEdit) return;
    setItemType(resolveItemType(searchParams.get(QUICK_CREATE_ITEM_TYPE_PARAM)));
  }, [isEdit, searchParams]);
  const [sku, setSku] = React.useState("");
  const [upc, setUpc] = React.useState("");
  const [purchaseTaxCode, setPurchaseTaxCode] = React.useState("");
  const [salesTaxCode, setSalesTaxCode] = React.useState("");
  const [taxCodes, setTaxCodes] = React.useState<Tax[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    fetchTaxesPage(1, 100, { is_active: true, dropdown: true })
      .then(({ items }) => {
        if (!cancelled) setTaxCodes(items);
      })
      .catch(() => {
        if (!cancelled) setTaxCodes([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const purchaseTaxOptions = React.useMemo<CheckmarkSelectOption[]>(
    () =>
      taxCodes
        .filter((t) => t.tax_type === "purchase" || t.tax_type === "both")
        .map((t) => ({
          value: String(t.id),
          label: t.code ? `${t.code} — ${t.name} (${t.rate}%)` : `${t.name} (${t.rate}%)`,
        })),
    [taxCodes],
  );

  const salesTaxOptions = React.useMemo<CheckmarkSelectOption[]>(
    () =>
      taxCodes
        .filter((t) => t.tax_type === "sales" || t.tax_type === "both")
        .map((t) => ({
          value: String(t.id),
          label: t.code ? `${t.code} — ${t.name} (${t.rate}%)` : `${t.name} (${t.rate}%)`,
        })),
    [taxCodes],
  );
  const [media, setMedia] = React.useState<ItemMediaDraft>(() => createEmptyItemMediaDraft());
  const [qty, setQty] = React.useState("");
  const [cost, setCost] = React.useState("");
  const [markup, setMarkup] = React.useState("0");
  const [markupType, setMarkupType] = React.useState<"percentage" | "fixed">("percentage");
  const [sell, setSell] = React.useState("");
  const [benefitType, setBenefitType] = React.useState<"percentage" | "fixed">("percentage");
  const [benefitCost, setBenefitCost] = React.useState("");
  const [marginType, setMarginType] = React.useState<"percentage" | "fixed">("percentage");
  const [marginCost, setMarginCost] = React.useState("");
  const [otherChargesType, setOtherChargesType] = React.useState<"percentage" | "fixed">("percentage");
  const [otherChargesCost, setOtherChargesCost] = React.useState("");
  const [labourRates, setLabourRates] = React.useState<LabourRate[]>([]);
  const [selectedLabourRateId, setSelectedLabourRateId] = React.useState("");
  const { formatMoneyValue } = useOrgCurrency();
  const [installationHours, setInstallationHours] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [touched, setTouched] = React.useState<{ name?: boolean; sku?: boolean; cost?: boolean; sell?: boolean }>({});
  const [serverErrors, setServerErrors] = React.useState<{ name?: string; sku?: string }>({});
  const [loadingExisting, setLoadingExisting] = React.useState(isEdit);
  const [screenError, setScreenError] = React.useState<string | null>(null);
  const isService = itemType === "service";

  React.useEffect(() => {
    if (!isService) return;
    let cancelled = false;
    fetchLabourRatesPage(1, 50, { is_active: true, dropdown: true })
      .then(({ items }) => {
        if (!cancelled) setLabourRates(items);
      })
      .catch(() => {
        if (!cancelled) setLabourRates([]);
      });
    return () => {
      cancelled = true;
    };
  }, [isService]);

  const labourRateOptions = React.useMemo(
    () =>
      labourRates.map((r) => ({
        value: String(r.id),
        label: r.name,
      })),
    [labourRates],
  );

  const [unitType, setUnitType] = React.useState("");
  const [unitTypeOptions, setUnitTypeOptions] = React.useState<InputWithEndSelectOption[]>([]);
  const [unitTypesError, setUnitTypesError] = React.useState<string | null>(null);
  const [unitTypeModalOpen, setUnitTypeModalOpen] = React.useState(false);
  const unitTypeQuickAdd = useSettingsQuickAdd({
    onOpen: () => setUnitTypeModalOpen(true),
    addLabel: tQuick("add.unitType"),
  });

  const handleUnitTypeCreated = React.useCallback((row: UnitType) => {
    const next = { value: String(row.id), label: formatUnitTypeShortLabel(row) };
    setUnitTypeOptions((prev) => {
      if (prev.some((opt) => opt.value === next.value)) {
        return prev.map((opt) => (opt.value === next.value ? next : opt));
      }
      return [...prev, next];
    });
    setUnitType(next.value);
    setUnitTypesError(null);
  }, []);

  const [length, setLength] = React.useState("");
  const [width, setWidth] = React.useState("");
  const [height, setHeight] = React.useState("");
  const [dimensionsUnit, setDimensionsUnit] = React.useState<DimensionUnit>("cm");
  const [weight, setWeight] = React.useState("");
  const [weightUnit, setWeightUnit] = React.useState<WeightUnit>("kg");
  const [vendorIds, setVendorIds] = React.useState<string[]>([]);
  const [vendorOptions, setVendorOptions] = React.useState<ItemSupplierOption[]>([]);
  const [vendorFallbackLabels, setVendorFallbackLabels] = React.useState<Record<string, string>>({});
  const [vendorsError, setVendorsError] = React.useState<string | null>(null);
  const pendingVendorRowRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (!isEdit || !itemId) return;
    let cancelled = false;
    (async () => {
      setLoadingExisting(true);
      setScreenError(null);
      try {
        const item = await fetchItem(itemId);
        if (!cancelled) {
          setName(item.name);
          setItemType(resolveItemType(item.item_type));
          setSku(String(item.sku ?? ""));
          setUpc(String(item.upc ?? ""));
          const ptc = item.purchase_tax_code;
          const ptcId = typeof ptc === "object" && ptc != null ? ptc.id : ptc;
          setPurchaseTaxCode(ptcId != null && Number.isFinite(Number(ptcId)) ? String(ptcId) : "");
          const stc = item.sales_tax_code;
          const stcId = typeof stc === "object" && stc != null ? stc.id : stc;
          setSalesTaxCode(stcId != null && Number.isFinite(Number(stcId)) ? String(stcId) : "");
          setMedia({
            frontFile: null,
            frontUrl: item.front_view ?? null,
            frontRemoved: false,
            rearFile: null,
            rearUrl: item.rear_view ?? null,
            rearRemoved: false,
            otherExistingUrls: extractOtherImageUrls(item.other_images),
            otherFiles: [],
          });
          setQty(String(item.quantity ?? 0));
          setCost(String(item.cost_price ?? 0));
          setMarkup(String(resolveItemDefaultMarkup(item)));
          setSell(String(item.selling_price ?? 0));
          setInstallationHours(
            item.installation_hours != null && String(item.installation_hours).trim() !== ""
              ? String(item.installation_hours)
              : "",
          );
          if (resolveItemType(item.item_type) === "service") {
            const str = (v: unknown) => (v != null && String(v).trim() !== "" ? String(v) : "");
            const kind = (v: unknown): "percentage" | "fixed" => (v === "fixed" ? "fixed" : "percentage");
            const lr = item.labour_rate;
            const lrId = typeof lr === "object" && lr !== null ? lr.id : typeof lr === "number" ? lr : null;
            setSelectedLabourRateId(lrId != null && Number.isFinite(lrId) && lrId > 0 ? String(lrId) : "");
            setCost(str(item.base_pay_per_hour ?? item.cost_price));
            setBenefitType(kind(item.benefit_cost_per_hour_type));
            setBenefitCost(str(item.benefit_cost_per_hour));
            setOtherChargesType(kind(item.other_charges_per_hour_type));
            setOtherChargesCost(str(item.other_charges_per_hour));
            setMarginType(kind(item.margin_cost_per_hour_type));
            setMarginCost(str(item.margin_cost_per_hour));
            setSell(str(item.client_charge_per_hour ?? item.selling_price));
          }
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
          setWeightUnit(
            item.weight_unit === "g" || item.weight_unit === "lb"
              ? item.weight_unit
              : "kg",
          );
          const loadedVendorIds = getItemVendorIds(item);
          setVendorIds(loadedVendorIds.map(String));
          setVendorFallbackLabels(itemVendorFallbackLabels(item));
          setTouched({});
        }
      } catch {
        if (!cancelled) setScreenError(t("loadError"));
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEdit, itemId, t]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setUnitTypesError(null);
      try {
        const { items } = await fetchUnitTypesPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          const options = items.map((row) => ({
            value: String(row.id),
            label: formatUnitTypeShortLabel(row),
          }));
          setUnitTypeOptions(options);
          setUnitType((prev) => resolveDefaultUnitTypeSelectValue(prev, options));
        }
      } catch {
        if (!cancelled) setUnitTypesError(tModal("unitTypesLoadError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tModal]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setVendorsError(null);
      try {
        const { items } = await fetchVendorsPage(1, 100, { is_active: true });
        if (!cancelled) {
          setVendorOptions(items.map(vendorToSupplierOption));
        }
      } catch {
        if (!cancelled) setVendorsError(tModal("vendorsLoadError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tModal]);

  const getFormDraft = React.useCallback(
    () => ({
      name,
      itemType,
      sku,
      qty,
      cost,
      markup,
      markupType,
      sell,
      installationHours,
      unitType,
      length,
      width,
      height,
      dimensionsUnit,
      weight,
      weightUnit,
      vendorIds,
    }),
    [
      name,
      itemType,
      sku,
      qty,
      cost,
      markup,
      markupType,
      sell,
      installationHours,
      unitType,
      length,
      width,
      height,
      dimensionsUnit,
      weight,
      weightUnit,
      vendorIds,
    ],
  );

  const restoreFormDraft = React.useCallback((draft: unknown) => {
    const saved = draft as Partial<{
      name: string;
      itemType: ItemType;
      sku: string;
      qty: string;
      cost: string;
      markup: string;
      markupType?: "percentage" | "fixed";
      sell: string;
      installationHours: string;
      unitType: string;
      length: string;
      width: string;
      height: string;
      dimensionsUnit: DimensionUnit;
      weight: string;
      weightUnit: WeightUnit;
      vendorIds: string[];
    }>;
    if (typeof saved.name === "string") setName(saved.name);
    if (saved.itemType === "goods" || saved.itemType === "service") setItemType(saved.itemType);
    if (typeof saved.sku === "string") setSku(saved.sku);
    if (typeof saved.qty === "string") setQty(saved.qty);
    if (typeof saved.cost === "string") setCost(saved.cost);
    if (typeof saved.markup === "string") setMarkup(saved.markup);
    if (saved.markupType === "fixed" || saved.markupType === "percentage") setMarkupType(saved.markupType);
    if (typeof saved.sell === "string") setSell(saved.sell);
    if (typeof saved.installationHours === "string") setInstallationHours(saved.installationHours);
    if (typeof saved.unitType === "string") setUnitType(saved.unitType);
    if (typeof saved.length === "string") setLength(saved.length);
    if (typeof saved.width === "string") setWidth(saved.width);
    if (typeof saved.height === "string") setHeight(saved.height);
    if (saved.dimensionsUnit === "cm" || saved.dimensionsUnit === "mm" || saved.dimensionsUnit === "m" || saved.dimensionsUnit === "in" || saved.dimensionsUnit === "ft") {
      setDimensionsUnit(saved.dimensionsUnit);
    }
    if (typeof saved.weight === "string") setWeight(saved.weight);
    if (saved.weightUnit === "kg" || saved.weightUnit === "g" || saved.weightUnit === "lb") {
      setWeightUnit(saved.weightUnit);
    }
    if (Array.isArray(saved.vendorIds)) setVendorIds(saved.vendorIds.map(String));
  }, []);

  const reloadVendors = React.useCallback(async () => {
    setVendorsError(null);
    try {
      const { items } = await fetchVendorsPage(1, 100, { is_active: true });
      setVendorOptions(items.map(vendorToSupplierOption));
    } catch {
      setVendorsError(tModal("vendorsLoadError"));
    }
  }, [tModal]);

  const vendorQuickCreate = useQuickCreate({
    kind: "vendor",
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });

  const [taxModalOpen, setTaxModalOpen] = React.useState(false);
  const [labourRateModalOpen, setLabourRateModalOpen] = React.useState(false);

  const taxQuickCreate = useSettingsQuickAdd({
    onOpen: () => setTaxModalOpen(true),
    addLabel: "Add tax code",
  });

  const labourRateQuickCreate = useSettingsQuickAdd({
    onOpen: () => setLabourRateModalOpen(true),
    addLabel: "Add labour rate",
  });

  useQuickCreateReturn({
    restoreFormDraft: !isEdit ? restoreFormDraft : undefined,
    onReloadOptions: reloadVendors,
    onApplySelect: ({ selectTarget, selectId }) => {
      if (selectTarget !== "vendor") return;
      const rowIndex = pendingVendorRowRef.current;
      pendingVendorRowRef.current = null;
      setVendorIds((prev) => pickSupplierIntoRows(prev, rowIndex, selectId));
    },
  });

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
  const costNPreview = numOrNull(cost);
  const sellNPreview = numOrNull(sell);
  const costInvalid = Boolean(touched.cost) && (costNPreview == null || costNPreview < 0);
  const sellInvalid = Boolean(touched.sell) && (sellNPreview == null || sellNPreview < 0);
  const nameError = nameInvalid ? tModal("nameError") : serverErrors.name;
  const skuError = skuInvalid ? tModal("skuError") : serverErrors.sku;
  const costError = costInvalid ? tModal("costPriceError") : undefined;
  const sellError = sellInvalid ? tModal("sellingPriceError") : undefined;

  const navigateAfterSave = React.useCallback(
    (savedId: number, fromCreate: boolean) => {
      router.replace(
        hrefAfterEntityCreate({
          createdId: savedId,
          selectTarget: fromCreate ? searchParams.get(QUICK_CREATE_SELECT_TARGET_PARAM) : null,
          backHref: safeBack,
          listPath: routes.dashboard.items,
        }),
      );
    },
    [router, safeBack, searchParams],
  );

  const duplicate = useDuplicateEntryConflict({
    getDetailHref: (existingId) => `${routes.dashboard.items}/${existingId}`,
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ name: true, sku: true, cost: true, sell: true });
    setServerErrors({});

    const nameTrim = name.trim();
    if (!nameTrim) return;

    if (isService) {
      const baseN = numOrNull(cost);
      if (baseN == null || baseN < 0) return;
      const labourRateId = selectedLabourRateId ? Number(selectedLabourRateId) : null;
      const labourPayload: LabourItemWritePayload = {
        name: nameTrim,
        item_type: "service",
        labour_rate: labourRateId != null && Number.isFinite(labourRateId) && labourRateId > 0 ? labourRateId : null,
        base_pay_per_hour: baseN,
        benefit_cost_per_hour_type: benefitType,
        benefit_cost_per_hour: numOrNull(benefitCost),
        other_charges_per_hour_type: otherChargesType,
        other_charges_per_hour: numOrNull(otherChargesCost),
        margin_cost_per_hour_type: marginType,
        margin_cost_per_hour: numOrNull(marginCost),
        client_charge_per_hour: numOrNull(sell),
        installation_hours: installationHours.trim() ? numOrNull(installationHours) : null,
      };
      setSubmitting(true);
      try {
        const saved =
          isEdit && itemId
            ? await updateItem(itemId, labourPayload)
            : await createItem({ ...labourPayload, is_composite: false });
        toastSuccess(isEdit ? tModal("updatedToast") : tModal("createdToast"));
        duplicate.clear();
        navigateAfterSave(saved.id, !isEdit);
      } catch (error) {
        if (!isEdit) duplicate.capture(error);
        const fieldErrors = getApiFieldErrorMap(error);
        if (fieldErrors.name) {
          setServerErrors({ name: fieldErrors.name });
          markApiErrorToasted(error);
        } else {
          toastApiError(error, t("loadError"));
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const skuTrim = isService ? sku.trim() || generateServiceItemSku(nameTrim) : sku.trim();
    if (!isService && !skuTrim) return;

    const qtyN = isService ? 0 : (numOrNull(qty) ?? 0);
    const costN = numOrNull(cost);
    const sellN = numOrNull(sell);
    const markupN = parseItemNumber(markup);
    if (costN == null || costN < 0 || sellN == null || sellN < 0) return;
    if (qtyN < 0) return;
    if (!Number.isFinite(markupN) || markupN < 0) return;
    const effectiveMarkupPct =
      !isService && markupType === "fixed" && costN > 0
        ? Math.round((markupN / costN) * 100 * 100) / 100
        : markupN;

    setSubmitting(true);
    try {
      const mediaPayload: Partial<ItemCreatePayload> = {
        ...(media.frontFile
          ? { front_view: media.frontFile }
          : media.frontRemoved
            ? { front_view: null }
            : {}),
        ...(media.rearFile
          ? { rear_view: media.rearFile }
          : media.rearRemoved
            ? { rear_view: null }
            : {}),
        ...(media.otherFiles.length > 0 ? { other_images: media.otherFiles } : {}),
      };

      const basePayload = {
        name: nameTrim,
        sku: skuTrim || generateServiceItemSku(nameTrim),
        upc: upc.trim() || null,
        ...(!isService
          ? {
              purchase_tax_code: purchaseTaxCode ? Number(purchaseTaxCode) : null,
              sales_tax_code: salesTaxCode ? Number(salesTaxCode) : null,
            }
          : {}),
        item_type: itemType,
        quantity: qtyN,
        cost_price: costN,
        default_markup: effectiveMarkupPct,
        selling_price: sellN,
        ...mediaPayload,
      };

      const goodsExtras = isService
        ? {
            installation_hours: installationHours.trim() ? numOrNull(installationHours) : null,
          }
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
              ...unitTypePayload,
              ...dimensionsUnitPayload,
              ...weightFields,
              ...vendorsPayload,
            };
          })();

      const createPayload: ItemCreatePayload = {
        ...basePayload,
        is_composite: false,
        ...goodsExtras,
      };
      const saved =
        isEdit && itemId
          ? await updateItem(itemId, { ...basePayload, ...goodsExtras })
          : await createItem(createPayload);
      toastSuccess(isEdit ? tModal("updatedToast") : tModal("createdToast"));
      duplicate.clear();
      navigateAfterSave(saved.id, !isEdit);
    } catch (error) {
      if (!isEdit) duplicate.capture(error);
      const fieldErrors = getApiFieldErrorMap(error);
      if (fieldErrors.name || fieldErrors.sku) {
        setServerErrors({ name: fieldErrors.name, sku: fieldErrors.sku });
        markApiErrorToasted(error);
      } else {
        toastApiError(error, t("loadError"));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="pb-12">
      <DetailPageHeader
        title={isEdit ? t("page.editTitle") : t("page.createTitle")}
        backHref={safeBack}
        backAriaLabel={t("detail.backAria")}
        subtitle={isEdit ? t("page.editSubtitle") : t("page.createSubtitle")}
        actions={
          <div className="flex items-center gap-2">
            <AppButton type="button" variant="secondary" size="sm" disabled={submitting} onClick={() => router.push(safeBack ?? routes.dashboard.items)}>
              {tModal("cancel")}
            </AppButton>
            <AppButton type="submit" form="item-form-screen" variant="primary" size="sm" loading={submitting}>
              {isEdit ? tModal("saveChanges") : tModal("save")}
            </AppButton>
          </div>
        }
      />
      <SurfaceShell className={dashboardPageSurfaceClassName()}>
        {loadingExisting ? (
          <div className="space-y-3 p-4 sm:p-6">
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : screenError ? (
          <div className="space-y-4 p-4 sm:p-6">
            <p className="text-sm text-red-600 dark:text-red-400">{screenError}</p>
          </div>
        ) : (
          <form id="item-form-screen" className="dashboard-form-body" onSubmit={(e) => void submit(e)}>
            <div className="form-fixed-fields flex flex-col gap-6 xl:flex-row xl:items-start">
              <div className="flex min-w-0 flex-1 flex-col gap-7 xl:max-w-[54rem]">
            {!isService ? (
                <FormFieldRow cols="2" from="md">
                  <FieldGroup label={tModal("name")} htmlFor={nameId} required>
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
                      placeholder={tModal("namePlaceholder")}
                      className={cn(surfaceInputClassName, nameError && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
                    />
                    {nameError ? (
                      <DuplicateEntryFieldError
                        message={nameError}
                        fieldKey="name"
                        conflict={duplicate.conflict}
                        existingHref={duplicate.existingHref}
                      />
                    ) : null}
                  </FieldGroup>

                  <FieldGroup label={tModal("sku")} htmlFor={skuId} required>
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
                      placeholder={tModal("skuPlaceholder")}
                      className={cn(surfaceInputClassName, skuError && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
                    />
                    {skuError ? (
                      <DuplicateEntryFieldError
                        message={skuError}
                        fieldKey="sku"
                        conflict={duplicate.conflict}
                        existingHref={duplicate.existingHref}
                      />
                    ) : null}
                  </FieldGroup>

                  <FieldGroup label="UPC" htmlFor="item-upc-input">
                    <input
                      id="item-upc-input"
                      type="text"
                      autoComplete="off"
                      value={upc}
                      onChange={(e) => setUpc(e.target.value)}
                      disabled={submitting}
                      placeholder="e.g. 012345678905"
                      className={surfaceInputClassName}
                    />
                  </FieldGroup>

                  <FieldGroup label="Purchase Tax Code" htmlFor="item-purchase-tax">
                    <CheckmarkSelect
                      id="item-purchase-tax"
                      listLabel="Purchase Tax Code"
                      buttonAriaLabel="Purchase Tax Code"
                      options={purchaseTaxOptions}
                      value={purchaseTaxCode}
                      onChange={setPurchaseTaxCode}
                      emptyLabel="Select purchase tax (optional)"
                      disabled={submitting}
                      portaled
                      searchable
                      clearable
                      onAdd={taxQuickCreate.onAdd}
                      addLabel={taxQuickCreate.addLabel}
                      addAriaLabel={taxQuickCreate.addAriaLabel}
                      className="w-full"
                    />
                  </FieldGroup>

                  <FieldGroup label="Sales Tax Code" htmlFor="item-sales-tax">
                    <CheckmarkSelect
                      id="item-sales-tax"
                      listLabel="Sales Tax Code"
                      buttonAriaLabel="Sales Tax Code"
                      options={salesTaxOptions}
                      value={salesTaxCode}
                      onChange={setSalesTaxCode}
                      emptyLabel="Select sales tax (optional)"
                      disabled={submitting}
                      portaled
                      searchable
                      clearable
                      onAdd={taxQuickCreate.onAdd}
                      addLabel={taxQuickCreate.addLabel}
                      addAriaLabel={taxQuickCreate.addAriaLabel}
                      className="w-full"
                    />
                  </FieldGroup>
                </FormFieldRow>
            ) : null}

            <FormFieldRow cols="2" from="md">
              {isService ? (
                <FieldGroup label={tModal("name")} htmlFor={nameId} required>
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
                    placeholder={tModal("namePlaceholder")}
                    className={cn(surfaceInputClassName, nameError && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
                  />
                  {nameError ? (
                    <DuplicateEntryFieldError
                      message={nameError}
                      fieldKey="name"
                      conflict={duplicate.conflict}
                      existingHref={duplicate.existingHref}
                    />
                  ) : null}
                </FieldGroup>
              ) : null}
              {!isService ? (
                <>

                  <FieldGroup label={tModal("quantity")} htmlFor={qtyId}>
                    <NumericInput id={qtyId} integer value={qty} onChange={setQty} disabled={submitting} />
                  </FieldGroup>

                  <FieldGroup label={tModal("unitType")} htmlFor={unitId}>
                    <CheckmarkSelect
                      id={unitId}
                      listLabel={tModal("unitType")}
                      buttonAriaLabel={tModal("unitType")}
                      options={unitTypeOptions}
                      value={unitType}
                      emptyLabel={tModal("unitTypePlaceholder")}
                      disabled={submitting || unitTypeOptions.length === 0}
                      portaled
                      searchable
                      clearable
                      className="w-full"
                      onChange={setUnitType}
                      onAdd={unitTypeQuickAdd.onAdd}
                      addAriaLabel={unitTypeQuickAdd.addAriaLabel}
                      addLabel={unitTypeQuickAdd.addLabel}
                    />
                    {unitTypesError ? (
                      <p className="mt-1.5 text-sm text-amber-700 dark:text-amber-300">{unitTypesError}</p>
                    ) : null}
                  </FieldGroup>
                </>
              ) : null}

              {isService ? (
                <>
                  {labourRateOptions.length > 0 ? (
                    <FieldGroup label="Labour Rate" htmlFor="labour-rate-card">
                      <CheckmarkSelect
                        id="labour-rate-card"
                        listLabel="Labour Rate"
                        buttonAriaLabel="Labour Rate"
                        options={labourRateOptions}
                        value={selectedLabourRateId}
                    emptyLabel="Select labour rate (optional)"
                    disabled={submitting}
                    portaled
                    searchable
                    clearable
                    onAdd={labourRateQuickCreate.onAdd}
                    addLabel={labourRateQuickCreate.addLabel}
                    addAriaLabel={labourRateQuickCreate.addAriaLabel}
                    className="w-full"
                        onChange={(nextId) => {
                          setSelectedLabourRateId(nextId);
                          const applyLabourRate = (picked: LabourRate) => {
                            const baseRaw = picked.base_pay_per_hour ?? picked.rate;
                            const rateNum = parseItemNumber(baseRaw);
                            const nextCost =
                              baseRaw != null && String(baseRaw).trim() !== "" && Number.isFinite(rateNum) && rateNum >= 0
                                ? String(rateNum)
                                : "";
                            const nextBType: "percentage" | "fixed" =
                              picked.benefit_cost_per_hour_type === "fixed" ? "fixed" : "percentage";
                            const nextBCost =
                              picked.benefit_cost_per_hour != null ? String(picked.benefit_cost_per_hour) : "";
                            const nextMType: "percentage" | "fixed" =
                              picked.margin_cost_per_hour_type === "fixed" ? "fixed" : "percentage";
                            const nextMCost =
                              picked.margin_cost_per_hour != null ? String(picked.margin_cost_per_hour) : "";
                            const nextOType: "percentage" | "fixed" =
                              picked.other_charges_per_hour_type === "fixed" ? "fixed" : "percentage";
                            const nextOCost =
                              picked.other_charges_per_hour != null ? String(picked.other_charges_per_hour) : "";

                            setCost(nextCost);
                            setBenefitType(nextBType);
                            setBenefitCost(nextBCost);
                            setMarginType(nextMType);
                            setMarginCost(nextMCost);
                            setOtherChargesType(nextOType);
                            setOtherChargesCost(nextOCost);

                            if (
                              picked.client_charge_per_hour != null &&
                              String(picked.client_charge_per_hour).trim() !== ""
                            ) {
                              setSell(String(picked.client_charge_per_hour));
                              return;
                            }
                            const baseN = Number.isFinite(rateNum) && rateNum >= 0 ? rateNum : 0;
                            const addPart = (m: "percentage" | "fixed", raw: string) => {
                              const v = parseItemNumber(raw);
                              if (!Number.isFinite(v) || v <= 0) return 0;
                              return m === "percentage" ? (baseN * v) / 100 : v;
                            };
                            const total =
                              baseN +
                              addPart(nextBType, nextBCost) +
                              addPart(nextMType, nextMCost) +
                              addPart(nextOType, nextOCost);
                            setSell(total > 0 ? total.toFixed(2) : "");
                          };

                          const cached = labourRates.find((r) => String(r.id) === nextId);
                          if (cached) applyLabourRate(cached);
                          const numericId = Number(nextId);
                          if (Number.isFinite(numericId) && numericId > 0) {
                            void fetchLabourRate(numericId)
                              .then((full) => applyLabourRate(full))
                              .catch(() => {
                                // Keep cached values if detail fetch fails.
                              });
                          }
                        }}
                      />
                    </FieldGroup>
                  ) : null}

                  <FieldGroup label="Base Pay Per Hour" htmlFor={costId} required>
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
                        const base = parseItemNumber(next);
                        const addPart = (m: "percentage" | "fixed", raw: string) => {
                          const v = parseItemNumber(raw);
                          if (!Number.isFinite(v) || v <= 0) return 0;
                          return m === "percentage" ? (base * v) / 100 : v;
                        };
                        const total =
                          (Number.isFinite(base) ? base : 0) +
                          addPart(benefitType, benefitCost) +
                          addPart(marginType, marginCost) +
                          addPart(otherChargesType, otherChargesCost);
                        setSell(total > 0 ? total.toFixed(2) : "");
                      }}
                      onBlur={() => setTouched((p) => ({ ...p, cost: true }))}
                      disabled={submitting}
                      invalid={!!costError}
                    />
                    <FieldErrorText>{costError}</FieldErrorText>
                  </FieldGroup>

                  <FieldGroup label="Benefit Cost Per Hour" htmlFor="labour-benefit-cost">
                    <div className="flex items-stretch">
                      <select
                        aria-label="Benefit Cost Per Hour type"
                        value={benefitType}
                        disabled={submitting}
                        onChange={(e) => {
                          const nextType = e.target.value === "fixed" ? "fixed" : "percentage";
                          setBenefitType(nextType);
                          const base = parseItemNumber(cost);
                          const addPart = (m: "percentage" | "fixed", raw: string) => {
                            const v = parseItemNumber(raw);
                            if (!Number.isFinite(v) || v <= 0) return 0;
                            return m === "percentage" ? (base * v) / 100 : v;
                          };
                          const total =
                            (Number.isFinite(base) ? base : 0) +
                            addPart(nextType, benefitCost) +
                            addPart(marginType, marginCost) +
                            addPart(otherChargesType, otherChargesCost);
                          setSell(total > 0 ? total.toFixed(2) : "");
                        }}
                        className="h-9 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="percentage">Percentage</option>
                        <option value="fixed">Fixed</option>
                      </select>
                      <NumericInput
                        id="labour-benefit-cost"
                        maxDecimals={2}
                        value={benefitCost}
                        onChange={(next) => {
                          setBenefitCost(next);
                          const base = parseItemNumber(cost);
                          const addPart = (m: "percentage" | "fixed", raw: string) => {
                            const v = parseItemNumber(raw);
                            if (!Number.isFinite(v) || v <= 0) return 0;
                            return m === "percentage" ? (base * v) / 100 : v;
                          };
                          const total =
                            (Number.isFinite(base) ? base : 0) +
                            addPart(benefitType, next) +
                            addPart(marginType, marginCost) +
                            addPart(otherChargesType, otherChargesCost);
                          setSell(total > 0 ? total.toFixed(2) : "");
                        }}
                        disabled={submitting}
                        className="rounded-l-none"
                      />
                    </div>
                  </FieldGroup>

                  <FieldGroup label="Margin Cost Per Hour" htmlFor="labour-margin-cost">
                    <div className="flex items-stretch">
                      <select
                        aria-label="Margin Cost Per Hour type"
                        value={marginType}
                        disabled={submitting}
                        onChange={(e) => {
                          const nextType = e.target.value === "fixed" ? "fixed" : "percentage";
                          setMarginType(nextType);
                          const base = parseItemNumber(cost);
                          const addPart = (m: "percentage" | "fixed", raw: string) => {
                            const v = parseItemNumber(raw);
                            if (!Number.isFinite(v) || v <= 0) return 0;
                            return m === "percentage" ? (base * v) / 100 : v;
                          };
                          const total =
                            (Number.isFinite(base) ? base : 0) +
                            addPart(benefitType, benefitCost) +
                            addPart(nextType, marginCost) +
                            addPart(otherChargesType, otherChargesCost);
                          setSell(total > 0 ? total.toFixed(2) : "");
                        }}
                        className="h-9 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="percentage">Percentage</option>
                        <option value="fixed">Fixed</option>
                      </select>
                      <NumericInput
                        id="labour-margin-cost"
                        maxDecimals={2}
                        value={marginCost}
                        onChange={(next) => {
                          setMarginCost(next);
                          const base = parseItemNumber(cost);
                          const addPart = (m: "percentage" | "fixed", raw: string) => {
                            const v = parseItemNumber(raw);
                            if (!Number.isFinite(v) || v <= 0) return 0;
                            return m === "percentage" ? (base * v) / 100 : v;
                          };
                          const total =
                            (Number.isFinite(base) ? base : 0) +
                            addPart(benefitType, benefitCost) +
                            addPart(marginType, next) +
                            addPart(otherChargesType, otherChargesCost);
                          setSell(total > 0 ? total.toFixed(2) : "");
                        }}
                        disabled={submitting}
                        className="rounded-l-none"
                      />
                    </div>
                  </FieldGroup>

                  <FieldGroup label="Other Charges Per Hour" htmlFor="labour-other-charges">
                    <div className="flex items-stretch">
                      <select
                        aria-label="Other Charges Per Hour type"
                        value={otherChargesType}
                        disabled={submitting}
                        onChange={(e) => {
                          const nextType = e.target.value === "fixed" ? "fixed" : "percentage";
                          setOtherChargesType(nextType);
                          const base = parseItemNumber(cost);
                          const addPart = (m: "percentage" | "fixed", raw: string) => {
                            const v = parseItemNumber(raw);
                            if (!Number.isFinite(v) || v <= 0) return 0;
                            return m === "percentage" ? (base * v) / 100 : v;
                          };
                          const total =
                            (Number.isFinite(base) ? base : 0) +
                            addPart(benefitType, benefitCost) +
                            addPart(marginType, marginCost) +
                            addPart(nextType, otherChargesCost);
                          setSell(total > 0 ? total.toFixed(2) : "");
                        }}
                        className="h-9 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="percentage">Percentage</option>
                        <option value="fixed">Fixed</option>
                      </select>
                      <NumericInput
                        id="labour-other-charges"
                        maxDecimals={2}
                        value={otherChargesCost}
                        onChange={(next) => {
                          setOtherChargesCost(next);
                          const base = parseItemNumber(cost);
                          const addPart = (m: "percentage" | "fixed", raw: string) => {
                            const v = parseItemNumber(raw);
                            if (!Number.isFinite(v) || v <= 0) return 0;
                            return m === "percentage" ? (base * v) / 100 : v;
                          };
                          const total =
                            (Number.isFinite(base) ? base : 0) +
                            addPart(benefitType, benefitCost) +
                            addPart(marginType, marginCost) +
                            addPart(otherChargesType, next);
                          setSell(total > 0 ? total.toFixed(2) : "");
                        }}
                        disabled={submitting}
                        className="rounded-l-none"
                      />
                    </div>
                  </FieldGroup>

                  <FieldGroup label="Client Charge Per Hour" htmlFor={sellId}>
                    <div className="relative">
                      <MoneyInput
                        id={sellId}
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        value={sell || "0"}
                        readOnly
                        disabled
                        className="bg-slate-100 pr-9 text-slate-700 dark:bg-slate-900/70 dark:text-slate-300"
                      />
                      <Lock
                        className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden
                      />
                    </div>
                    <FieldErrorText>{sellError}</FieldErrorText>
                  </FieldGroup>

                  <FieldGroup label={tModal("installationHours")} htmlFor="item-installation-hours">
                    <NumericInput
                      id="item-installation-hours"
                      maxDecimals={2}
                      value={installationHours}
                      onChange={setInstallationHours}
                      placeholder={tModal("installationHoursPlaceholder")}
                      disabled={submitting}
                    />
                  </FieldGroup>
                </>
              ) : (
                <>
                  <FieldGroup label={tModal("costPrice")} htmlFor={costId} required>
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
                      onBlur={() => setTouched((p) => ({ ...p, cost: true }))}
                      disabled={submitting}
                      invalid={!!costError}
                    />
                    <FieldErrorText>{costError}</FieldErrorText>
                  </FieldGroup>

                  <FieldGroup label={tModal("markup")} htmlFor={markupId}>
                    <div className="flex items-stretch">
                      <select
                        aria-label={`${tModal("markup")} type`}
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

                  <FieldGroup label={tModal("sellingPrice")} htmlFor={sellId} required>
                    <MoneyInput
                      id={sellId}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      value={sell}
                      onChange={(e) => setSell(e.target.value)}
                      onBlur={() => setTouched((p) => ({ ...p, sell: true }))}
                      disabled={submitting}
                      invalid={!!sellError}
                    />
                    <FieldErrorText>{sellError}</FieldErrorText>
                  </FieldGroup>
                </>
              )}
            </FormFieldRow>

            {!isService ? (
              <>
                <FormSubsection title={tModal("fulfilmentDetails")}>
                  <FormFieldRow cols="2" from="md" className="gap-4">
                    <FieldGroup label={tModal("dimensions")} htmlFor="item-dimensions">
                      <DimensionsLwhInput
                        id="item-dimensions"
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
                        unitAriaLabel={tModal("dimensionsUnit")}
                        lengthAriaLabel={tModal("dimensionsLength")}
                        widthAriaLabel={tModal("dimensionsWidth")}
                        heightAriaLabel={tModal("dimensionsHeight")}
                        disabled={submitting}
                      />
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{tModal("dimensionsHint")}</p>
                    </FieldGroup>
                    <FieldGroup label={tModal("weight")} htmlFor="item-weight">
                      <InputWithEndSelect
                        inputId="item-weight"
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
                        selectAriaLabel={tModal("weightUnit")}
                      />
                    </FieldGroup>
                  </FormFieldRow>
                </FormSubsection>
              </>
            ) : null}
              </div>
              {!isService ? (
                <aside className="order-first w-full max-w-[26rem] shrink-0 xl:sticky xl:top-4 xl:order-none xl:w-[22rem]">
                  <ItemMediaUploadCard value={media} onChange={setMedia} disabled={submitting} />
                </aside>
              ) : null}
            </div>
          </form>
        )}
      </SurfaceShell>

      <UnitTypeFormModal
        open={unitTypeModalOpen}
        onClose={() => setUnitTypeModalOpen(false)}
        onSaved={handleUnitTypeCreated}
      />
      <TaxCodeFormModal
        open={taxModalOpen}
        onClose={() => setTaxModalOpen(false)}
        onSaved={(created) => {
          setTaxCodes((prev) => [...prev, created]);
        }}
      />
      <LabourRateFormModal
        open={labourRateModalOpen}
        onClose={() => setLabourRateModalOpen(false)}
        onSaved={(created) => {
          setLabourRates((prev) => [...prev, created]);
          setSelectedLabourRateId(String(created.id));
          if (created.base_pay_per_hour != null) setCost(String(created.base_pay_per_hour));
          if (created.benefit_cost_per_hour_type) setBenefitType(created.benefit_cost_per_hour_type);
          if (created.benefit_cost_per_hour != null) setBenefitCost(String(created.benefit_cost_per_hour));
          if (created.margin_cost_per_hour_type) setMarginType(created.margin_cost_per_hour_type);
          if (created.margin_cost_per_hour != null) setMarginCost(String(created.margin_cost_per_hour));
          if (created.other_charges_per_hour_type) setOtherChargesType(created.other_charges_per_hour_type);
          if (created.other_charges_per_hour != null) setOtherChargesCost(String(created.other_charges_per_hour));
        }}
      />
    </div>
  );
}
