"use client";

import * as React from "react";
import { Paperclip, Upload, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useFormBackUrl } from "@/shared/hooks/use-entity-detail-back";
import {
  createCompositeItem,
  fetchCompositeItem,
  updateCompositeItem,
} from "@/features/composite-items/api/composite-item.api";
import { fetchInstallationTypesPage } from "@/features/installation-types/api/installation-type.api";
import { InstallationTypeFormModal } from "@/features/installation-types/components/installation-type-form-modal";
import type { InstallationType } from "@/features/installation-types/types/installation-type.types";
import { getInstallationTypeId } from "@/features/items/utils/item-installation-type.util";
import { formatInstallationTypeLabel } from "@/features/installation-types/utils/installation-type-display.util";
import { fetchUnitTypesPage } from "@/features/unit-types/api/unit-type.api";
import { UnitTypeFormModal } from "@/features/unit-types/components/unit-type-form-modal";
import type { UnitType } from "@/features/unit-types/types/unit-type.types";
import { formatUnitTypeShortLabel } from "@/features/unit-types/utils/unit-type-display.util";
import { getUnitTypeId, resolveDefaultUnitTypeSelectValue } from "@/features/items/utils/item-unit-type.util";
import {
  composeDimensionsInput,
  parseDimensionsInput,
} from "@/features/items/utils/item-dimensions-input.util";
import type { ItemAttachmentWriteRef } from "@/features/items/utils/item-write-form-data.util";
import {
  hasItemAttachment,
  resolveItemAttachmentLabel,
  resolveItemAttachmentUrl,
} from "@/features/items/utils/item-attachment-display.util";
import { fetchItem, fetchItemsPage } from "@/features/items/api/item.api";
import { ItemSourceSearch } from "@/features/items/components/item-source-search";
import { fetchTaxesPage } from "@/features/taxes/api/tax.api";
import type { Tax } from "@/features/taxes/types/tax.types";
import { TaxCodeFormModal } from "@/features/taxes/components/tax-code-form-modal";
import {
  ItemMediaUploadCard,
  createEmptyItemMediaDraft,
  extractOtherImageUrls,
  type ItemMediaDraft,
} from "@/features/items/components/item-media-upload-card";
import { cn } from "@/core/utils/http.util";
import type {
  DimensionUnit,
  InstallationCostType,
  ItemAttachment,
  ItemComponentRef,
  WeightUnit,
} from "@/features/items/types/item.types";
import type { Item } from "@/features/items/types/item.types";
import { routes } from "@/shared/config/routes";
import { toastError, toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import {
  DuplicateEntryFieldError,
  getApiFieldErrorMap,
  useDuplicateEntryConflict,
} from "@/shared/form";
import { markApiErrorToasted } from "@/core/errors/api-error-toast.util";
import type { CompositeItemCreatePayload } from "@/features/composite-items/types/composite-item.types";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import { useQuickCreate, useSettingsQuickAdd } from "@/shared/hooks/use-quick-create";
import { useQuickCreateReturn } from "@/shared/hooks/use-quick-create-return";
import { clearQuickCreateFormDraft } from "@/shared/utils/quick-create-form-draft.util";
import { buildEntityDetailHrefAfterSave } from "@/shared/utils/detail-from-list.util";
import {
  QUICK_CREATE_SELECT_TARGET_PARAM,
  hrefAfterEntityCreate,
  resolveFormBackUrl,
} from "@/shared/utils/quick-create-navigation.util";
import { checkmarkOptionsExcludingUsed } from "@/shared/utils/checkmark-options-excluding.util";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
import {
  formatCompositePriceInput,
  sumCompositeComponentPrices,
} from "@/features/composite-items/utils/composite-component-prices.util";
import {
  AppButton,
  CheckmarkSelect,
  type CheckmarkSelectOption,
  FieldErrorText,
  FieldGroup,
  FormFieldRow,
  FormSubsection,
  DimensionsLwhInput,
  InputWithEndSelect,
  LineItemsAddBar,
  LineItemsAddButton,
  LineItemsCard,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
  MoneyInput,
  NumericInput,
  QtyStepper,
  SurfaceShell,
  surfaceInputClassName,
  dashboardPageSurfaceClassName,
} from "@/shared/ui";
import { resolveItemDefaultMarkup } from "@/features/items/utils/item-pricing.util";
import {
  CompositeLabourPriceCells,
  compositePartColumns,
} from "@/features/composite-items/components/composite-part-cells";
import { parseOrgMoneyOrNull } from "@/shared/money/format-money.util";

type Props = {
  mode: "create" | "edit";
  itemId?: number;
};

type ComponentRow = {
  id: string;
  dbId?: number;
  child_item: string;
  quantity: string;
  kind?: "parts" | "labour";
  /** Labour install hours still follow the item's `installation_hours` until the user edits them. */
  hoursAuto?: boolean;
  /** Optional inline overrides for Parts rows. */
  markup?: string;
  sellingPrice?: string;
  discount?: string;
  discountType?: "percentage" | "fixed";
  salesTaxCodeId?: string;
  salesTaxRate?: string;
  /** Optional inline overrides for Labour rows (Base Pay/hr stays read-only). */
  benefitCost?: string;
  benefitType?: "percentage" | "fixed";
  marginCost?: string;
  marginType?: "percentage" | "fixed";
  otherCost?: string;
  otherType?: "percentage" | "fixed";
  clientCharge?: string;
};

type AttachmentDraft = {
  key: string;
  id?: number;
  file?: File;
  file_name?: string;
  file_url?: string;
  removed?: boolean;
};

function nextAttachmentKey(): string {
  return `att-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function attachmentLabel(draft: AttachmentDraft): string {
  if (draft.file?.name) return draft.file.name;
  if (draft.file_name?.trim()) return draft.file_name.trim();
  return resolveItemAttachmentLabel({
    id: draft.id,
    file_name: draft.file_name,
    file: draft.file_url,
  });
}

function attachmentUrl(draft: AttachmentDraft): string | null {
  return resolveItemAttachmentUrl({ file: draft.file_url, file_url: draft.file_url });
}

function mapApiAttachments(rows: ItemAttachment[] | null | undefined): AttachmentDraft[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter(hasItemAttachment).map((row) => ({
    key: nextAttachmentKey(),
    id: row.id,
    file_name: row.file_name ?? undefined,
    file_url: resolveItemAttachmentUrl(row) ?? undefined,
  }));
}

function buildAttachmentRefs(drafts: AttachmentDraft[]): ItemAttachmentWriteRef[] {
  const out: ItemAttachmentWriteRef[] = [];
  for (const draft of drafts) {
    if (draft.removed && draft.id != null) {
      out.push({ id: draft.id, is_deleted: true });
    } else if (draft.file) {
      out.push({ file: draft.file });
    }
  }
  return out;
}

function nextRowId(): string {
  return `comp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toNumberOrNull(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function installationTypeIdPayload(value: string): { installation_type?: number } {
  const id = toNumberOrNull(value);
  if (id == null || id <= 0) return {};
  return { installation_type: id };
}

function unitTypeIdPayload(value: string): { unit_type?: number } {
  const id = toNumberOrNull(value);
  if (id == null || id <= 0) return {};
  return { unit_type: id };
}

function installationCostPayload(
  costRaw: string,
  typeRaw: InstallationCostType,
): { installation_cost?: number; installation_cost_type?: InstallationCostType } {
  const cost = parseOrgMoneyOrNull(costRaw);
  if (cost == null || cost < 0) return {};
  return { installation_cost: cost, installation_cost_type: typeRaw };
}

function dimensionsPayload(
  lengthRaw: string,
  widthRaw: string,
  heightRaw: string,
): { length?: number | null; width?: number | null; height?: number | null } {
  const lengthN = toNumberOrNull(lengthRaw);
  const widthN = toNumberOrNull(widthRaw);
  const heightN = toNumberOrNull(heightRaw);
  // Backend expects `length`, `width`, `height` together. If any is missing/invalid, send nothing.
  if (lengthN == null || widthN == null || heightN == null) return {};
  return { length: lengthN, width: widthN, height: heightN };
}

function weightPayload(valueRaw: string, unitRaw: WeightUnit): { weight?: number; weight_unit?: WeightUnit } {
  const value = toNumberOrNull(valueRaw);
  if (value == null || value < 0) return {};
  return { weight: value, weight_unit: unitRaw };
}

export function CompositeItemFormScreen({ mode, itemId }: Props) {
  const t = useTranslations("Dashboard.compositeItems");
  const tModal = useTranslations("Dashboard.compositeItems.modal");
  const tQuick = useTranslations("Dashboard.quickCreate");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const safeBack = useFormBackUrl("composite-items", routes.dashboard.compositeItems);
  const isEdit = mode === "edit";
  const pendingItemRowRef = React.useRef<string | null>(null);

  const nameId = React.useId();
  const skuId = React.useId();
  const unitId = React.useId();
  const qtyId = React.useId();
  const costId = React.useId();
  const sellId = React.useId();

  const [name, setName] = React.useState("");
  const [sku, setSku] = React.useState("");
  const [upc, setUpc] = React.useState("");
  const [purchaseTaxCode, setPurchaseTaxCode] = React.useState("");
  const [salesTaxCode, setSalesTaxCode] = React.useState("");
  const [taxCodes, setTaxCodes] = React.useState<Tax[]>([]);
  const [summaryDiscount, setSummaryDiscount] = React.useState("");
  const [summaryDiscountType, setSummaryDiscountType] = React.useState<"percentage" | "fixed">("percentage");
  const [summaryAdjustment, setSummaryAdjustment] = React.useState("");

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
  const [qty, setQty] = React.useState("0");
  const [cost, setCost] = React.useState("0");
  const [sell, setSell] = React.useState("0");
  const costManualRef = React.useRef(isEdit);
  const sellManualRef = React.useRef(isEdit);
  const [componentTab, setComponentTab] = React.useState<"parts" | "labour">("parts");
  const [rows, setRows] = React.useState<ComponentRow[]>([{ id: nextRowId(), child_item: "", quantity: "1", kind: "parts" }]);
  const [deletedComponents, setDeletedComponents] = React.useState<
    { id: number; child_item: number; quantity: number; is_deleted: true }[]
  >([]);
  const initialValuesRef = React.useRef<{
    name: string;
    sku: string;
    quantity: number;
    cost_price: number;
    selling_price: number;
    installation_type: number | null;
    unit_type: number | null;
    installation_cost: number | null;
    installation_cost_type: InstallationCostType | null;
    installation_hours: number | null;
    length: number | null;
    width: number | null;
    height: number | null;
    dimensions_unit: DimensionUnit | null;
    weight: number | null;
    weight_unit: WeightUnit;
    components: { id?: number; child_item: number; quantity: number }[];
  } | null>(null);

  const [installationType, setInstallationType] = React.useState("");
  const [installationTypeOptions, setInstallationTypeOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const [installationTypesError, setInstallationTypesError] = React.useState<string | null>(null);
  const [unitType, setUnitType] = React.useState("");
  const [unitTypeOptions, setUnitTypeOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const [unitTypesError, setUnitTypesError] = React.useState<string | null>(null);
  const [unitTypeModalOpen, setUnitTypeModalOpen] = React.useState(false);
  const [installationTypeModalOpen, setInstallationTypeModalOpen] = React.useState(false);
  const [installationCost, setInstallationCost] = React.useState("");
  const [installationCostType, setInstallationCostType] = React.useState<InstallationCostType>("fixed_amount");
  const [installationHours, setInstallationHours] = React.useState("");
  const [length, setLength] = React.useState("");
  const [width, setWidth] = React.useState("");
  const [height, setHeight] = React.useState("");
  const [dimensionsInput, setDimensionsInput] = React.useState("");
  const [dimensionsUnit, setDimensionsUnit] = React.useState<DimensionUnit>("cm");
  const [weight, setWeight] = React.useState("");
  const [weightUnit, setWeightUnit] = React.useState<WeightUnit>("kg");
  const [attachmentDrafts, setAttachmentDrafts] = React.useState<AttachmentDraft[]>([]);
  const initialAttachmentDraftsRef = React.useRef<AttachmentDraft[]>([]);
  const attachmentInputRef = React.useRef<HTMLInputElement>(null);
  const [itemOptions, setItemOptions] = React.useState<Item[]>([]);
  const [itemsError, setItemsError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [nameTouched, setNameTouched] = React.useState(false);
  const [skuTouched, setSkuTouched] = React.useState(false);
  const [serverErrors, setServerErrors] = React.useState<{ name?: string; sku?: string }>({});
  const [componentsTouched, setComponentsTouched] = React.useState(false);
  const [loadingExisting, setLoadingExisting] = React.useState(isEdit);
  const [screenError, setScreenError] = React.useState<string | null>(null);

  const openUnitTypeModal = React.useCallback(() => setUnitTypeModalOpen(true), []);
  const openInstallationTypeModal = React.useCallback(() => setInstallationTypeModalOpen(true), []);
  const unitTypeAddLabel = tQuick("add.unitType");
  const installationTypeAddLabel = tQuick("add.installationType");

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

  const handleInstallationTypeCreated = React.useCallback((row: InstallationType) => {
    const next = { value: String(row.id), label: formatInstallationTypeLabel(row) };
    setInstallationTypeOptions((prev) => {
      if (prev.some((opt) => opt.value === next.value)) {
        return prev.map((opt) => (opt.value === next.value ? next : opt));
      }
      return [...prev, next];
    });
    setInstallationType(next.value);
    setInstallationTypesError(null);
  }, []);

  const nameInvalid = (nameTouched && name.trim().length === 0) || Boolean(serverErrors.name);
  const skuInvalid = (skuTouched && sku.trim().length === 0) || Boolean(serverErrors.sku);
  const nameError =
    nameTouched && name.trim().length === 0 ? tModal("nameError") : serverErrors.name;
  const skuError =
    skuTouched && sku.trim().length === 0 ? tModal("skuError") : serverErrors.sku;
  const hasAtLeastOneComponentItem = rows.some((r) => r.child_item.trim().length > 0);
  const componentsInvalid = componentsTouched && !hasAtLeastOneComponentItem;
  const partsItemSelectOptions = React.useMemo<CheckmarkSelectOption[]>(
    () => itemOptions.filter((it) => it.item_type !== "service").map((it) => ({ value: String(it.id), label: it.name })),
    [itemOptions],
  );
  const labourItemSelectOptions = React.useMemo<CheckmarkSelectOption[]>(
    () => itemOptions.filter((it) => it.item_type === "service").map((it) => ({ value: String(it.id), label: it.name })),
    [itemOptions],
  );
  const itemById = React.useMemo(() => new Map(itemOptions.map((it) => [String(it.id), it])), [itemOptions]);
  const rowKind = React.useCallback(
    (r: ComponentRow): "parts" | "labour" => {
      const it = itemById.get(r.child_item);
      if (it) return it.item_type === "service" ? "labour" : "parts";
      return r.kind === "labour" ? "labour" : "parts";
    },
    [itemById],
  );
  const partsRows = React.useMemo(() => rows.filter((r) => rowKind(r) === "parts"), [rows, rowKind]);
  const labourRows = React.useMemo(() => rows.filter((r) => rowKind(r) === "labour"), [rows, rowKind]);
  const activeRows = componentTab === "labour" ? labourRows : partsRows;
  const partColumns = React.useMemo(() => {
    if (componentTab === "labour") {
      return [
        { id: "name", header: tModal("partName"), required: true, width: "w-[14rem]" },
        { id: "basePay", header: "Base Pay/hr", width: "w-[8rem]", align: "right" as const },
        { id: "benefit", header: "Benefit/hr", width: "w-[9.5rem]", align: "right" as const },
        { id: "margin", header: "Margin/hr", width: "w-[9.5rem]", align: "right" as const },
        { id: "other", header: "Other/hr", width: "w-[9.5rem]", align: "right" as const },
        { id: "clientCharge", header: "Client Charge/hr", width: "w-[9rem]", align: "right" as const },
        { id: "hours", header: tModal("partInstallHours"), width: "w-[6.5rem]", align: "center" as const },
        { id: "total", header: "Total", width: "w-[8rem]", align: "right" as const },
      ];
    }
    return compositePartColumns(
      {
        name: tModal("partName"),
        costPrice: tModal("partCostPrice"),
        sellPrice: tModal("partSellPrice"),
        markup: tModal("partMarkup"),
        quantity: tModal("componentQuantity"),
        installHours: tModal("partInstallHours"),
      },
      { nameRequired: true, mode: componentTab },
    );
  }, [tModal, componentTab]);

  const draftReturnTo = React.useMemo(() => {
    const qs = searchParams.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  const getFormDraft = React.useCallback(
    () => ({
      name,
      sku,
      qty,
      cost,
      sell,
      installationType,
      unitType,
      installationCost,
      installationCostType,
      installationHours,
      length,
      width,
      height,
      dimensionsInput,
      dimensionsUnit,
      weight,
      weightUnit,
      rows,
    }),
    [
      name,
      sku,
      qty,
      cost,
      sell,
      installationType,
      unitType,
      installationCost,
      installationCostType,
      installationHours,
      length,
      width,
      height,
      dimensionsInput,
      dimensionsUnit,
      weight,
      weightUnit,
      rows,
    ],
  );

  const restoreFormDraft = React.useCallback((draft: unknown) => {
    const saved = draft as {
      name?: string;
      sku?: string;
      qty?: string;
      cost?: string;
      sell?: string;
      installationType?: string;
      unitType?: string;
      installationCost?: string;
      installationCostType?: InstallationCostType;
      installationHours?: string;
      length?: string;
      width?: string;
      height?: string;
      dimensionsInput?: string;
      dimensionsUnit?: DimensionUnit;
      weight?: string;
      weightUnit?: WeightUnit;
      rows?: ComponentRow[];
    };
    if (typeof saved.name === "string") setName(saved.name);
    if (typeof saved.sku === "string") setSku(saved.sku);
    if (typeof saved.qty === "string") setQty(saved.qty);
    if (typeof saved.cost === "string") {
      setCost(saved.cost);
      // Keep auto-calc enabled so CP/SP refresh after quick-creating a component item.
    }
    if (typeof saved.sell === "string") {
      setSell(saved.sell);
    }
    if (typeof saved.installationType === "string") setInstallationType(saved.installationType);
    if (typeof saved.unitType === "string") setUnitType(saved.unitType);
    if (typeof saved.installationCost === "string") setInstallationCost(saved.installationCost);
    if (saved.installationCostType === "fixed_amount" || saved.installationCostType === "rate_per_hr") {
      setInstallationCostType(saved.installationCostType);
    }
    if (typeof saved.installationHours === "string") setInstallationHours(saved.installationHours);
    if (typeof saved.length === "string") setLength(saved.length);
    if (typeof saved.width === "string") setWidth(saved.width);
    if (typeof saved.height === "string") setHeight(saved.height);
    if (typeof saved.dimensionsUnit === "string") {
      const v = saved.dimensionsUnit;
      setDimensionsUnit(v);
    }
    if (typeof saved.dimensionsInput === "string") {
      setDimensionsInput(saved.dimensionsInput);
      const parsed = parseDimensionsInput(saved.dimensionsInput);
      setLength(parsed.length);
      setWidth(parsed.width);
      setHeight(parsed.height);
    } else {
      setDimensionsInput(composeDimensionsInput(saved.length ?? "", saved.width ?? "", saved.height ?? ""));
    }
    if (typeof saved.weight === "string") setWeight(saved.weight);
    if (saved.weightUnit === "kg" || saved.weightUnit === "g" || saved.weightUnit === "lb") {
      setWeightUnit(saved.weightUnit);
    }
    if (Array.isArray(saved.rows) && saved.rows.length > 0) setRows(saved.rows);
  }, []);

  React.useEffect(() => {
    if (costManualRef.current && sellManualRef.current) return;
    const totals = sumCompositeComponentPrices(rows, itemOptions);
    if (!costManualRef.current) setCost(formatCompositePriceInput(totals.cost));
    if (!sellManualRef.current) setSell(formatCompositePriceInput(totals.sell));
  }, [rows, itemOptions]);

  const reloadItems = React.useCallback(async () => {
    setItemsError(null);
    try {
      const { items: next } = await fetchItemsPage(1, 20, { isComposite: false, dropdown: true });
      setItemOptions(next);
    } catch {
      setItemsError(tModal("itemsLoadError"));
    }
  }, [tModal]);

  /** Ensure a newly created / selected component item is in options with price fields. */
  const ensureItemInOptions = React.useCallback(async (id: number) => {
    try {
      const item = await fetchItem(id);
      setItemOptions((prev) => {
        const idx = prev.findIndex((row) => row.id === item.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...item };
          return next;
        }
        return [item, ...prev];
      });
    } catch {
      // Keep existing options; select still works with fallback label.
    }
  }, []);

  const detailedItemIdsRef = React.useRef<Set<number>>(new Set());
  React.useEffect(() => {
    for (const r of rows) {
      const id = toNumberOrNull(r.child_item);
      if (id == null || detailedItemIdsRef.current.has(id)) continue;
      detailedItemIdsRef.current.add(id);
      void ensureItemInOptions(id);
    }
  }, [rows, ensureItemInOptions]);

  const itemQuickCreate = useQuickCreate({
    kind: "item",
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });

  const [taxModalOpen, setTaxModalOpen] = React.useState(false);

  const taxQuickCreate = useSettingsQuickAdd({
    onOpen: () => setTaxModalOpen(true),
    addLabel: "Add tax code",
  });

  const updateRowChildItem = React.useCallback((rowId: string, value: string) => {
    setRows((prev) => {
      return prev.map((x) => {
        if (x.id !== rowId) return x;

        const oldChildItemId = toNumberOrNull(x.child_item);
        if (x.dbId && oldChildItemId != null) {
          setDeletedComponents((del) => {
            if (del.some((d) => d.id === x.dbId)) return del;
            return [
              ...del,
              {
                id: x.dbId!,
                child_item: oldChildItemId,
                quantity: toNumberOrNull(x.quantity) ?? 1,
                is_deleted: true,
              },
            ];
          });
        }

        const newChildItemId = toNumberOrNull(value);
        let newDbId: number | undefined = undefined;
        if (newChildItemId != null) {
          const initialMatch = initialValuesRef.current?.components.find(
            (c) => c.child_item === newChildItemId,
          );
          if (initialMatch) {
            newDbId = initialMatch.id;
            setDeletedComponents((del) => del.filter((d) => d.id !== initialMatch.id));
          }
        }

        return { ...x, child_item: value, dbId: newDbId, hoursAuto: x.kind === "labour" };
      });
    });
  }, []);

  React.useEffect(() => {
    setRows((prev) => {
      let changed = false;
      const next = prev.map((r) => {
        if (!r.hoursAuto || !r.child_item) return r;
        const it = itemById.get(r.child_item);
        if (!it || it.item_type !== "service") return r;
        const hours = Number(it.installation_hours);
        if (!Number.isFinite(hours) || hours <= 0) return r;
        const hoursStr = String(hours);
        if (r.quantity === hoursStr) return r;
        changed = true;
        return { ...r, quantity: hoursStr };
      });
      return changed ? next : prev;
    });
  }, [itemById, rows]);

  const removeRow = React.useCallback((rowId: string) => {
    setRows((prev) => {
      const rowToRemove = prev.find((r) => r.id === rowId);
      if (rowToRemove && rowToRemove.dbId) {
        const cid = toNumberOrNull(rowToRemove.child_item);
        const q = toNumberOrNull(rowToRemove.quantity) ?? 1;
        if (cid != null) {
          setDeletedComponents((del) => {
            if (del.some((d) => d.id === rowToRemove.dbId)) return del;
            return [
              ...del,
              {
                id: rowToRemove.dbId!,
                child_item: cid,
                quantity: q,
                is_deleted: true,
              },
            ];
          });
        }
      }
      return normalizeRows(prev.filter((x) => x.id !== rowId));
    });
  }, []);

  useQuickCreateReturn({
    restoreFormDraft: !isEdit ? restoreFormDraft : undefined,
    onReloadOptions: reloadItems,
    onApplySelect: ({ selectTarget, selectId }) => {
      if (selectTarget !== "item") return;
      const rowId = pendingItemRowRef.current;
      if (rowId) {
        setRows((prev) => {
          return prev.map((x) => {
            if (x.id !== rowId) return x;

            const oldChildItemId = toNumberOrNull(x.child_item);
            if (x.dbId && oldChildItemId != null) {
              setDeletedComponents((del) => {
                if (del.some((d) => d.id === x.dbId)) return del;
                return [
                  ...del,
                  {
                    id: x.dbId!,
                    child_item: oldChildItemId,
                    quantity: toNumberOrNull(x.quantity) ?? 1,
                    is_deleted: true,
                  },
                ];
              });
            }

            const newChildItemId = toNumberOrNull(selectId);
            let newDbId: number | undefined = undefined;
            if (newChildItemId != null) {
              const initialMatch = initialValuesRef.current?.components.find(
                (c) => c.child_item === newChildItemId,
              );
              if (initialMatch) {
                newDbId = initialMatch.id;
                setDeletedComponents((del) => del.filter((d) => d.id !== initialMatch.id));
              }
            }

            return { ...x, child_item: selectId, dbId: newDbId };
          });
        });
      } else {
        setRows((prev) => {
          const emptyIdx = prev.findIndex((r) => !r.child_item.trim());
          if (emptyIdx >= 0) {
            const newChildItemId = toNumberOrNull(selectId);
            let newDbId: number | undefined = undefined;
            if (newChildItemId != null) {
              const initialMatch = initialValuesRef.current?.components.find(
                (c) => c.child_item === newChildItemId,
              );
              if (initialMatch) {
                newDbId = initialMatch.id;
                setDeletedComponents((del) => del.filter((d) => d.id !== initialMatch.id));
              }
            }
            return prev.map((x, i) => (i === emptyIdx ? { ...x, child_item: selectId, dbId: newDbId } : x));
          }
          const newId = nextRowId();
          const newChildItemId = toNumberOrNull(selectId);
          let newDbId: number | undefined = undefined;
          if (newChildItemId != null) {
            const initialMatch = initialValuesRef.current?.components.find(
              (c) => c.child_item === newChildItemId,
            );
            if (initialMatch) {
              newDbId = initialMatch.id;
              setDeletedComponents((del) => del.filter((d) => d.id !== initialMatch.id));
            }
          }
          return [...prev, { id: newId, child_item: selectId, quantity: "1", dbId: newDbId }];
        });
      }
      pendingItemRowRef.current = null;
      // Re-enable auto CP/SP from component prices after quick-create return.
      costManualRef.current = false;
      sellManualRef.current = false;
      const selectedId = toNumberOrNull(selectId);
      if (selectedId != null) {
        void ensureItemInOptions(selectedId);
      }
    },
  });

  const itemOptionsForRow = React.useCallback(
    (rowId: string, kind: "parts" | "labour") =>
      checkmarkOptionsExcludingUsed(
        kind === "labour" ? labourItemSelectOptions : partsItemSelectOptions,
        rows.filter((r) => r.id !== rowId).map((r) => r.child_item),
        rows.find((r) => r.id === rowId)?.child_item ?? "",
      ),
    [partsItemSelectOptions, labourItemSelectOptions, rows],
  );

  React.useEffect(() => {
    let cancelled = false;

    (async () => {
      setItemsError(null);
      try {
        const itemsRes = await fetchItemsPage(1, 20, { isComposite: false, dropdown: true });
        if (!cancelled) setItemOptions(itemsRes.items);
      } catch {
        if (!cancelled) setItemsError(tModal("itemsLoadError"));
      }
    })();

    (async () => {
      setInstallationTypesError(null);
      try {
        const installationTypesRes = await fetchInstallationTypesPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          setInstallationTypeOptions(
            installationTypesRes.items.map((row) => ({
              value: String(row.id),
              label: formatInstallationTypeLabel(row),
            })),
          );
        }
      } catch {
        if (!cancelled) setInstallationTypesError(tModal("installationTypesLoadError"));
      }
    })();

    (async () => {
      setUnitTypesError(null);
      try {
        const unitTypesRes = await fetchUnitTypesPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          const options = unitTypesRes.items.map((row) => ({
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
    if (!isEdit || !itemId) return;
    let cancelled = false;
    (async () => {
      setLoadingExisting(true);
      setScreenError(null);
      try {
        const item = await fetchCompositeItem(itemId);
        if (!cancelled) {
          setName(item.name ?? "");
          setSku(String(item.sku ?? ""));
          setQty(String(item.quantity ?? 0));
          setCost(String(item.cost_price ?? 0));
          setSell(String(item.selling_price ?? 0));
          costManualRef.current = true;
          sellManualRef.current = true;
          const installationTypeId = getInstallationTypeId(item.installation_type);
          setInstallationType(installationTypeId != null ? String(installationTypeId) : "");
          const unitTypeId = getUnitTypeId(item.unit_type);
          setUnitType(unitTypeId != null ? String(unitTypeId) : "");
          setInstallationCost(
            item.installation_cost != null && String(item.installation_cost).trim() !== ""
              ? String(item.installation_cost)
              : "",
          );
          const costType = item.installation_cost_type;
          setInstallationCostType(costType === "rate_per_hr" ? "rate_per_hr" : "fixed_amount");
          setInstallationHours(
            item.installation_hours != null && String(item.installation_hours).trim() !== ""
              ? String(item.installation_hours)
              : "",
          );
          setLength(item.length != null && String(item.length).trim() !== "" ? String(item.length) : "");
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
          setWidth(item.width != null && String(item.width).trim() !== "" ? String(item.width) : "");
          setHeight(item.height != null && String(item.height).trim() !== "" ? String(item.height) : "");
          const dimUnit =
            item.dimensions_unit === "cm" || item.dimensions_unit === "mm" || item.dimensions_unit === "m"
              ? item.dimensions_unit
              : item.dimensions_unit === "in" || item.dimensions_unit === "ft"
                ? item.dimensions_unit
                : "cm";
          setDimensionsUnit(dimUnit);
          setDimensionsInput(
            item.length != null && item.width != null && item.height != null
              ? composeDimensionsInput(String(item.length), String(item.width), String(item.height))
              : typeof item.dimensions === "string"
                ? item.dimensions
                : "",
          );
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
          setWeightUnit(item.weight_unit === "g" || item.weight_unit === "lb" ? item.weight_unit : "kg");
          const attDrafts = mapApiAttachments(item.attachments);
          setAttachmentDrafts(attDrafts);
          initialAttachmentDraftsRef.current = attDrafts.map((d) => ({ ...d }));
          const comps = item.components ?? [];
          setRows(
            comps.length > 0
              ? comps.map((c) => ({
                  id: nextRowId(),
                  dbId: c.id,
                  child_item: String(c.child_item),
                  quantity: String(c.quantity),
                }))
              : [{ id: nextRowId(), child_item: "", quantity: "1" }],
          );
          setDeletedComponents([]);
          initialValuesRef.current = {
            name: item.name ?? "",
            sku: String(item.sku ?? ""),
            quantity: Number(item.quantity ?? 0),
            cost_price: Number(item.cost_price ?? 0),
            selling_price: Number(item.selling_price ?? 0),
            installation_type: installationTypeId != null ? installationTypeId : null,
            unit_type: unitTypeId != null ? unitTypeId : null,
            installation_cost: toNumberOrNull(String(item.installation_cost ?? "")),
            installation_cost_type:
              item.installation_cost_type === "rate_per_hr" ? "rate_per_hr" : "fixed_amount",
            installation_hours: toNumberOrNull(String(item.installation_hours ?? "")),
            length: toNumberOrNull(String(item.length ?? "")),
            width: toNumberOrNull(String(item.width ?? "")),
            height: toNumberOrNull(String(item.height ?? "")),
            dimensions_unit: dimUnit,
            weight: toNumberOrNull(String(item.weight ?? "")),
            weight_unit: item.weight_unit === "g" || item.weight_unit === "lb" ? item.weight_unit : "kg",
            components: comps.map((c) => ({
              id: c.id,
              child_item: Number(c.child_item),
              quantity: Number(c.quantity),
            })),
          };
          setNameTouched(false);
          setSkuTouched(false);
          setComponentsTouched(false);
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

  function normalizeRows(next: ComponentRow[]): ComponentRow[] {
    if (next.length === 0) return [{ id: nextRowId(), child_item: "", quantity: "1" }];
    return next;
  }

  function areComponentsEqual(
    initial: { id?: number; child_item: number; quantity: number }[],
    currentActive: (ItemComponentRef & { id?: number })[],
    deleted: { id?: number; child_item: number; quantity: number; is_deleted?: boolean }[]
  ): boolean {
    if (deleted.length > 0) return false;
    if (initial.length !== currentActive.length) return false;
    for (const c of currentActive) {
      const initMatch = initial.find((i) => i.child_item === c.child_item);
      if (!initMatch) return false;
      if (initMatch.quantity !== c.quantity) return false;
    }
    return true;
  }

  function buildComponents(): (ItemComponentRef & { id?: number })[] | null {
    const out: (ItemComponentRef & { id?: number })[] = [];
    const seen = new Set<number>();
    for (const r of rows) {
      const cid = toNumberOrNull(r.child_item);
      const q = toNumberOrNull(r.quantity);
      if (r.child_item.trim() === "") continue;
      if (cid == null || q == null || q <= 0) return null;
      if (seen.has(cid)) return null;
      seen.add(cid);
      const compObj: any = { child_item: cid, quantity: q };
      if (r.dbId != null) {
        compObj.id = r.dbId;
      }
      out.push(compObj);
    }
    return out;
  }

  const duplicate = useDuplicateEntryConflict({
    getDetailHref: (existingId) => `${routes.dashboard.compositeItems}/${existingId}`,
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setNameTouched(true);
    setSkuTouched(true);
    setComponentsTouched(true);
    const qtyN = Number(qty);
    const costN = Number(cost);
    const sellN = Number(sell);
    if (!name.trim() || !sku.trim()) return;
    if (!Number.isFinite(qtyN) || qtyN < 0) return;
    if (!Number.isFinite(costN) || costN < 0) return;
    if (!Number.isFinite(sellN) || sellN < 0) return;
    if (!hasAtLeastOneComponentItem) return;

    const comps = buildComponents();
    if (!comps) {
      toastError(tModal("duplicateComponentError"));
      return;
    }

    const installationTypePayload = installationTypeIdPayload(installationType);
    const unitTypePayload = unitTypeIdPayload(unitType);
    const installationCostFields = installationCost.trim()
      ? installationCostPayload(installationCost, installationCostType)
      : {};
    const installationHoursValue = installationHours.trim()
      ? toNumberOrNull(installationHours)
      : null;
    const dimensionsFields = dimensionsPayload(length, width, height);
    const hasDimensions = Object.keys(dimensionsFields).length > 0;
    const weightFields = weight.trim() ? weightPayload(weight, weightUnit) : {};
    const attachmentRefs = buildAttachmentRefs(attachmentDrafts);

    setSubmitting(true);
    setServerErrors({});
    try {
      let saved: any;
      if (isEdit && itemId) {
        if (!initialValuesRef.current) {
          throw new Error("Initial values not loaded");
        }
        const init = initialValuesRef.current;
        const payload: any = {};
        if (name.trim() !== init.name) payload.name = name.trim();
        if (sku.trim() !== init.sku) payload.sku = sku.trim();
        if (qtyN !== init.quantity) payload.quantity = qtyN;
        if (costN !== init.cost_price) payload.cost_price = costN;
        if (sellN !== init.selling_price) payload.selling_price = sellN;

        const currentInstType = toNumberOrNull(installationType);
        if (currentInstType !== init.installation_type) {
          payload.installation_type = currentInstType;
        }

        const currentUnitType = toNumberOrNull(unitType);
        if (currentUnitType !== init.unit_type) {
          payload.unit_type = currentUnitType;
        }

        const currentInstCost = installationCost.trim() ? parseOrgMoneyOrNull(installationCost) : null;
        if (currentInstCost !== init.installation_cost) {
          payload.installation_cost = currentInstCost;
        }
        if (installationCostType !== (init.installation_cost_type ?? "fixed_amount")) {
          payload.installation_cost_type = installationCost.trim() ? installationCostType : null;
        }
        if (installationHoursValue !== init.installation_hours) {
          payload.installation_hours = installationHoursValue;
        }
        const currentLength = length.trim() ? toNumberOrNull(length) : null;
        if (currentLength !== init.length) {
          payload.length = currentLength;
        }

        const currentWidth = width.trim() ? toNumberOrNull(width) : null;
        if (currentWidth !== init.width) {
          payload.width = currentWidth;
        }

        const currentHeight = height.trim() ? toNumberOrNull(height) : null;
        if (currentHeight !== init.height) {
          payload.height = currentHeight;
        }

        if (hasDimensions) {
          const initDimsUnit = init.dimensions_unit ?? "cm";
          if (dimensionsUnit !== initDimsUnit) {
            payload.dimensions_unit = dimensionsUnit;
          }
        } else if ([length, width, height].every((v) => !v.trim())) {
          const initDimsUnit = init.dimensions_unit ?? "cm";
          if (initDimsUnit != null) {
            payload.dimensions_unit = null;
          }
        }
        const currentWeight = weight.trim() ? toNumberOrNull(weight) : null;
        if (currentWeight !== init.weight) {
          payload.weight = currentWeight;
        }
        if (weightUnit !== (init.weight_unit ?? "kg")) {
          payload.weight_unit = weight.trim() ? weightUnit : null;
        }

        const compsEqual = areComponentsEqual(init.components, comps, deletedComponents);
        if (!compsEqual) {
          payload.components = [...comps, ...deletedComponents];
        }
        payload.upc = upc.trim() || null;
        payload.purchase_tax_code = purchaseTaxCode ? Number(purchaseTaxCode) : null;
        payload.sales_tax_code = salesTaxCode ? Number(salesTaxCode) : null;
        if (media.frontFile) payload.front_view = media.frontFile;
        else if (media.frontRemoved) payload.front_view = null;
        if (media.rearFile) payload.rear_view = media.rearFile;
        else if (media.rearRemoved) payload.rear_view = null;
        if (media.otherFiles.length > 0) payload.other_images = media.otherFiles;

        if (Object.keys(payload).length === 0 && attachmentRefs.length === 0) {
          toastSuccess(tModal("updatedToast"));
          router.replace(buildEntityDetailHrefAfterSave(routes.dashboard.compositeItems, itemId, safeBack));
          return;
        }

        saved = await updateCompositeItem(itemId, payload, { attachmentRefs });
      } else {
        const createBody: CompositeItemCreatePayload = {
          name: name.trim(),
          sku: sku.trim(),
          upc: upc.trim() || null,
          purchase_tax_code: purchaseTaxCode ? Number(purchaseTaxCode) : null,
          sales_tax_code: salesTaxCode ? Number(salesTaxCode) : null,
          ...(media.frontFile ? { front_view: media.frontFile } : {}),
          ...(media.rearFile ? { rear_view: media.rearFile } : {}),
          ...(media.otherFiles.length > 0 ? { other_images: media.otherFiles } : {}),
          quantity: qtyN,
          cost_price: costN,
          selling_price: sellN,
          components: comps,
          ...installationTypePayload,
          ...unitTypePayload,
          ...installationCostFields,
          ...(installationHoursValue != null ? { installation_hours: installationHoursValue } : {}),
          ...dimensionsFields,
          ...(hasDimensions ? { dimensions_unit: dimensionsUnit } : {}),
          ...weightFields,
        };
        saved = await createCompositeItem(createBody, { attachmentRefs });
      }

      toastSuccess(isEdit ? tModal("updatedToast") : tModal("createdToast"));
      duplicate.clear();
      if (!isEdit) clearQuickCreateFormDraft(draftReturnTo);
      router.replace(
        hrefAfterEntityCreate({
          createdId: saved.id,
          selectTarget: isEdit ? null : searchParams.get(QUICK_CREATE_SELECT_TARGET_PARAM),
          backHref: safeBack,
          listPath: routes.dashboard.compositeItems,
        }),
      );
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

  const noItems = itemOptions.length === 0;

  const installationCostTypeOptions = React.useMemo<CheckmarkSelectOption[]>(
    () => [
      { value: "fixed_amount", label: tModal("installationCostTypeFixed") },
      { value: "rate_per_hr", label: tModal("installationCostTypeRate") },
    ],
    [tModal],
  );

  const weightUnitOptions = React.useMemo<CheckmarkSelectOption[]>(
    () => [
      { value: "kg", label: "kg" },
      { value: "g", label: "g" },
      { value: "lb", label: "lb" },
    ],
    [],
  );

  const visibleAttachments = attachmentDrafts.filter((d) => !d.removed);

  function onAttachmentFilesSelected(files: FileList | null) {
    if (!files?.length) return;
    const next = Array.from(files).map((file) => ({
      key: nextAttachmentKey(),
      file,
      file_name: file.name,
    }));
    setAttachmentDrafts((prev) => [...prev, ...next]);
    if (attachmentInputRef.current) attachmentInputRef.current.value = "";
  }

  function removeAttachment(key: string) {
    setAttachmentDrafts((prev) =>
      prev
        .map((d) => {
          if (d.key !== key) return d;
          if (d.id != null) return { ...d, removed: true };
          return null;
        })
        .filter((d): d is AttachmentDraft => d != null),
    );
  }

  return (
    <div className="w-full min-w-0 shrink-0">
      <DetailPageHeader
        title={isEdit ? t("page.editTitle") : t("page.createTitle")}
        backHref={safeBack}
        backAriaLabel={t("detail.backAria")}
        subtitle={isEdit ? t("page.editSubtitle") : t("page.createSubtitle")}
        actions={
          <div className="flex items-center gap-2">
            <AppButton type="button" variant="secondary" size="sm" disabled={submitting} onClick={() => router.push(safeBack ?? routes.dashboard.compositeItems)}>
              {tModal("cancel")}
            </AppButton>
            <AppButton type="submit" form="composite-item-form-screen" variant="primary" size="sm" loading={submitting} disabled={noItems}>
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
          <form id="composite-item-form-screen" className="dashboard-form-body" onSubmit={(e) => void submit(e)}>
            <div className="form-fixed-fields flex flex-col gap-6 xl:flex-row xl:items-start">
              <div className="flex min-w-0 flex-1 flex-col gap-7 xl:max-w-[54rem]">
              <FormFieldRow cols="2" from="md">
                <FieldGroup label={tModal("name")} htmlFor={nameId} required>
                  <input
                    id={nameId}
                    type="text"
                    autoComplete="off"
                    value={name}
                    onChange={(e) => {
                      setName(sanitizeTitleInput(e.target.value));
                      if (serverErrors.name) setServerErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    onBlur={() => setNameTouched(true)}
                    disabled={submitting}
                    placeholder={tModal("namePlaceholder")}
                    className={cn(surfaceInputClassName, nameInvalid && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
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
                      setSku(e.target.value);
                      if (serverErrors.sku) setServerErrors((prev) => ({ ...prev, sku: undefined }));
                    }}
                    onBlur={() => setSkuTouched(true)}
                    disabled={submitting}
                    placeholder={tModal("skuPlaceholder")}
                    className={cn(surfaceInputClassName, skuInvalid && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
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
                <FieldGroup label="UPC" htmlFor="composite-upc-input">
                  <input
                    id="composite-upc-input"
                    type="text"
                    autoComplete="off"
                    value={upc}
                    onChange={(e) => setUpc(e.target.value)}
                    disabled={submitting}
                    placeholder="e.g. 012345678905"
                    className={surfaceInputClassName}
                  />
                </FieldGroup>
                <FieldGroup label="Purchase Tax Code" htmlFor="composite-purchase-tax">
                  <CheckmarkSelect
                    id="composite-purchase-tax"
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
                <FieldGroup label="Sales Tax Code" htmlFor="composite-sales-tax">
                  <CheckmarkSelect
                    id="composite-sales-tax"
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
            <FormFieldRow cols="2" from="md">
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
                  onAdd={openUnitTypeModal}
                  addAriaLabel={unitTypeAddLabel}
                  addLabel={unitTypeAddLabel}
                />
                {unitTypesError ? (
                  <p className="mt-1.5 text-sm text-amber-700 dark:text-amber-300">{unitTypesError}</p>
                ) : null}
              </FieldGroup>
              <FieldGroup label={tModal("quantity")} htmlFor={qtyId} required>
                <NumericInput
                  id={qtyId}
                  integer
                  value={qty}
                  onChange={setQty}
                  disabled={submitting}
                />
              </FieldGroup>
              <FieldGroup label={tModal("installationType")}>
                {installationTypesError ? (
                  <p className="mb-1.5 text-sm text-amber-700 dark:text-amber-300">{installationTypesError}</p>
                ) : null}
                <CheckmarkSelect
                  listLabel={tModal("installationType")}
                  buttonAriaLabel={tModal("installationType")}
                  value={installationType}
                  onChange={setInstallationType}
                  options={installationTypeOptions}
                  emptyLabel={tModal("installationTypePlaceholder")}
                  disabled={submitting}
                  portaled
                  searchable
                  clearable
                  className="w-full"
                  onAdd={openInstallationTypeModal}
                  addAriaLabel={installationTypeAddLabel}
                  addLabel={installationTypeAddLabel}
                />
              </FieldGroup>
            </FormFieldRow>
            <FormSubsection title={tModal("fulfilmentDetails")}>
              <FormFieldRow cols="2" from="md" className="gap-4">
                <FieldGroup label={tModal("dimensions")} htmlFor="composite-dimensions">
                  <DimensionsLwhInput
                    id="composite-dimensions"
                    length={length}
                    width={width}
                    height={height}
                    onChange={(next) => {
                      setLength(next.length);
                      setWidth(next.width);
                      setHeight(next.height);
                      setDimensionsInput(composeDimensionsInput(next.length, next.width, next.height));
                    }}
                    unit={dimensionsUnit}
                    onUnitChange={(v) => setDimensionsUnit((v as DimensionUnit) ?? "cm")}
                    unitAriaLabel={tModal("dimensionsUnit")}
                    lengthAriaLabel={tModal("dimensionsLength")}
                    widthAriaLabel={tModal("dimensionsWidth")}
                    heightAriaLabel={tModal("dimensionsHeight")}
                    disabled={submitting}
                  />
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{tModal("dimensionsHint")}</p>
                </FieldGroup>
                <FieldGroup label={tModal("weight")} htmlFor="composite-weight">
                  <InputWithEndSelect
                    inputId="composite-weight"
                    inputType="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    inputValue={weight}
                    onInputChange={setWeight}
                    disabled={submitting}
                    selectValue={weightUnit}
                    onSelectChange={(v) => setWeightUnit((v as WeightUnit) || "kg")}
                    selectOptions={weightUnitOptions}
                    selectAriaLabel={tModal("weightUnit")}
                  />
                </FieldGroup>
              </FormFieldRow>
            </FormSubsection>
              </div>
              <aside className="order-first w-full max-w-[26rem] shrink-0 xl:sticky xl:top-4 xl:order-none xl:w-[22rem]">
                <ItemMediaUploadCard value={media} onChange={setMedia} disabled={submitting} />
              </aside>
            </div>
            <div className="space-y-2">
              {itemsError ? <p className="text-sm text-amber-700 dark:text-amber-300">{itemsError}</p> : null}
              <LineItemsCard
                title="Parts & Labour"
                count={
                  componentTab === "labour"
                    ? `${labourRows.filter((r) => r.child_item).length} labour`
                    : tModal("componentCount", { count: partsRows.filter((r) => r.child_item).length })
                }
                headerRight={
                  <ItemSourceSearch
                    sources={["item"]}
                    itemType={componentTab === "labour" ? "service" : "goods"}
                    placeholder={componentTab === "labour" ? "Search labour" : "Search item"}
                    disabled={submitting}
                    excludeIds={new Set(rows.map((r) => Number(r.child_item)).filter((n) => Number.isFinite(n) && n > 0))}
                    className="w-60 sm:w-72"
                    onPick={(pick) => {
                      if (pick.item) {
                        const picked = pick.item;
                        setItemOptions((prev) =>
                          prev.some((o) => o.id === picked.id) ? prev : [...prev, picked],
                        );
                      }
                      const idStr = String(pick.itemId);
                      const targetKind: "parts" | "labour" =
                        pick.item?.item_type === "service" || componentTab === "labour" ? "labour" : "parts";
                      const defaultQty =
                        targetKind === "labour" && pick.item?.installation_hours != null && Number(pick.item.installation_hours) > 0
                          ? String(pick.item.installation_hours)
                          : "1";
                      setRows((prev) => {
                        const emptyIdx = prev.findIndex((r) => !r.child_item && rowKind(r) === targetKind);
                        if (emptyIdx >= 0) {
                          return prev.map((r, i) =>
                            i === emptyIdx
                              ? { ...r, child_item: idStr, quantity: defaultQty, kind: targetKind, hoursAuto: targetKind === "labour" }
                              : r,
                          );
                        }
                        return [
                          ...prev,
                          {
                            id: nextRowId(),
                            child_item: idStr,
                            quantity: defaultQty,
                            kind: targetKind,
                            hoursAuto: targetKind === "labour",
                          },
                        ];
                      });
                    }}
                  />
                }
              >
                <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50/60 px-4 pt-2 dark:border-slate-800 dark:bg-slate-900/40">
                  {(
                    [
                      { id: "parts", label: tModal("components"), count: partsRows.filter((r) => r.child_item).length },
                      { id: "labour", label: "Labour", count: labourRows.filter((r) => r.child_item).length },
                    ] as const
                  ).map((tab) => {
                    const active = componentTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setComponentTab(tab.id)}
                        className={
                          active
                            ? "relative -mb-px inline-flex items-center gap-1.5 border-b-2 border-[color:var(--dash-accent)] px-3 py-2 text-xs font-semibold text-[color:var(--dash-accent)]"
                            : "relative -mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                        }
                      >
                        <span>{tab.label}</span>
                        <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <LineItemsTable
                  minWidth="min-w-[78rem]"
                  columns={partColumns}
                >
                  {activeRows.map((r) => (
                    <LineItemsRow key={r.id}>
                      <LineItemsCell>
                        <CheckmarkSelect
                          listLabel={componentTab === "labour" ? "Labour" : tModal("childItem")}
                          buttonAriaLabel={componentTab === "labour" ? "Labour" : tModal("childItem")}
                          value={r.child_item}
                          onChange={(v) => updateRowChildItem(r.id, v)}
                          options={itemOptionsForRow(r.id, componentTab)}
                          emptyLabel={componentTab === "labour" ? "Select labour" : tModal("childItemPlaceholder")}
                          disabled={submitting || noItems}
                          portaled
                          searchable
                          size="sm"
                          className="w-full"
                          onAdd={
                            itemQuickCreate.onAdd
                              ? () => {
                                  pendingItemRowRef.current = r.id;
                                  itemQuickCreate.onAdd?.();
                                }
                              : undefined
                          }
                          addAriaLabel={itemQuickCreate.addAriaLabel}
                          addLabel={itemQuickCreate.addLabel}
                        />
                      </LineItemsCell>
                      {componentTab === "parts" ? (() => {
                        const partItem = itemById.get(r.child_item);
                        const unitPrice = partItem ? Number(partItem.cost_price) : Number.NaN;
                        const hasUnitPrice = Number.isFinite(unitPrice);
                        const defaultMarkup = partItem ? resolveItemDefaultMarkup(partItem) : 0;
                        const markupStr = r.markup ?? (partItem ? String(defaultMarkup) : "");
                        const sellStr =
                          r.sellingPrice ??
                          (partItem && partItem.selling_price != null ? String(partItem.selling_price) : "");
                        const sellNum = Number(sellStr);
                        const qtyNum = Math.max(1, Number.parseInt(r.quantity, 10) || 1);
                        const discType: "percentage" | "fixed" = r.discountType ?? "percentage";
                        const discStr = r.discount ?? "";
                        const discNum = Number(discStr);
                        const itemTaxObj = partItem?.sales_tax_code;
                        const defaultTaxId =
                          itemTaxObj && typeof itemTaxObj === "object" && itemTaxObj.id != null
                            ? String(itemTaxObj.id)
                            : typeof itemTaxObj === "number"
                              ? String(itemTaxObj)
                              : "";
                        const selectedTaxId = r.salesTaxCodeId !== undefined ? r.salesTaxCodeId : defaultTaxId;
                        const matchedTax = selectedTaxId
                          ? taxCodes.find((tc) => String(tc.id) === selectedTaxId)
                          : undefined;
                        const taxNum = matchedTax
                          ? Number(matchedTax.rate)
                          : selectedTaxId && itemTaxObj && typeof itemTaxObj === "object" && itemTaxObj.rate != null
                            ? Number(itemTaxObj.rate)
                            : 0;
                        const sub = (Number.isFinite(sellNum) ? sellNum : 0) * qtyNum;
                        const discAmt =
                          Number.isFinite(discNum) && discNum > 0
                            ? discType === "fixed"
                              ? discNum
                              : (sub * discNum) / 100
                            : 0;
                        const afterDisc = Math.max(0, sub - discAmt);
                        const rowTotal =
                          afterDisc + (Number.isFinite(taxNum) && taxNum > 0 ? (afterDisc * taxNum) / 100 : 0);

                        return (
                          <>
                            <LineItemsCell align="right" className="whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-400">
                              {hasUnitPrice ? `$ ${unitPrice.toFixed(2)}` : "—"}
                            </LineItemsCell>
                            <LineItemsCell align="right">
                              <div className="relative">
                                <NumericInput
                                  maxDecimals={2}
                                  value={markupStr}
                                  disabled={submitting || !partItem}
                                  aria-label="Markup"
                                  onChange={(nextMarkup) => {
                                    const m = Number(nextMarkup);
                                    const nextSell =
                                      hasUnitPrice && Number.isFinite(m)
                                        ? (unitPrice * (1 + m / 100)).toFixed(2)
                                        : sellStr;
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id ? { ...x, markup: nextMarkup, sellingPrice: nextSell } : x,
                                      ),
                                    );
                                  }}
                                  className="h-8 w-full pr-5 text-right tabular-nums"
                                />
                                <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                                  %
                                </span>
                              </div>
                            </LineItemsCell>
                            <LineItemsCell align="right">
                              <NumericInput
                                maxDecimals={2}
                                value={sellStr}
                                disabled={submitting || !partItem}
                                aria-label="Selling Price"
                                onChange={(nextSell) =>
                                  setRows((prev) =>
                                    prev.map((x) => (x.id === r.id ? { ...x, sellingPrice: nextSell } : x)),
                                  )
                                }
                                className="h-8 w-full text-right tabular-nums"
                              />
                            </LineItemsCell>
                            <LineItemsCell align="center">
                              <QtyStepper
                                value={qtyNum}
                                disabled={submitting}
                                ariaLabel={tModal("componentQuantity")}
                                onChange={(n) =>
                                  setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, quantity: String(n) } : x)))
                                }
                              />
                            </LineItemsCell>
                            <LineItemsCell align="right">
                              <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                                <NumericInput
                                  size="sm"
                                  maxDecimals={2}
                                  value={discStr}
                                  disabled={submitting || !partItem}
                                  aria-label="Discount"
                                  placeholder="0"
                                  onChange={(nextDisc) =>
                                    setRows((prev) =>
                                      prev.map((x) => (x.id === r.id ? { ...x, discount: nextDisc } : x)),
                                    )
                                  }
                                  className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                                />
                                <select
                                  aria-label="Discount type"
                                  value={discType}
                                  disabled={submitting || !partItem}
                                  onChange={(e) =>
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id
                                          ? { ...x, discountType: e.target.value === "fixed" ? "fixed" : "percentage" }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                >
                                  <option value="percentage">%</option>
                                  <option value="fixed">$</option>
                                </select>
                              </div>
                            </LineItemsCell>
                            <LineItemsCell>
                              <CheckmarkSelect
                                listLabel="Sales Tax"
                                buttonAriaLabel="Sales Tax"
                                options={salesTaxOptions}
                                value={selectedTaxId}
                                onChange={(nextTaxId) =>
                                  setRows((prev) =>
                                    prev.map((x) => (x.id === r.id ? { ...x, salesTaxCodeId: nextTaxId } : x)),
                                  )
                                }
                                emptyLabel="Select tax"
                                disabled={submitting || !partItem}
                                portaled
                                searchable
                                clearable
                                size="sm"
                                onAdd={taxQuickCreate.onAdd}
                                addLabel={taxQuickCreate.addLabel}
                                addAriaLabel={taxQuickCreate.addAriaLabel}
                                className="w-full"
                              />
                            </LineItemsCell>
                            <LineItemsCell align="right" className="whitespace-nowrap font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {partItem ? `$ ${rowTotal.toFixed(2)}` : "—"}
                            </LineItemsCell>
                          </>
                        );
                      })() : (() => {
                        const labItem = itemById.get(r.child_item);
                        const basePay = labItem ? Number(labItem.base_pay_per_hour ?? labItem.cost_price) : Number.NaN;
                        const hasBase = Number.isFinite(basePay);
                        const baseN = hasBase && basePay >= 0 ? basePay : 0;
                        const bType: "percentage" | "fixed" =
                          r.benefitType ?? (labItem?.benefit_cost_per_hour_type === "fixed" ? "fixed" : "percentage");
                        const bVal =
                          r.benefitCost ?? (labItem?.benefit_cost_per_hour != null ? String(labItem.benefit_cost_per_hour) : "");
                        const mType: "percentage" | "fixed" =
                          r.marginType ?? (labItem?.margin_cost_per_hour_type === "fixed" ? "fixed" : "percentage");
                        const mVal =
                          r.marginCost ?? (labItem?.margin_cost_per_hour != null ? String(labItem.margin_cost_per_hour) : "");
                        const oType: "percentage" | "fixed" =
                          r.otherType ?? (labItem?.other_charges_per_hour_type === "fixed" ? "fixed" : "percentage");
                        const oVal =
                          r.otherCost ?? (labItem?.other_charges_per_hour != null ? String(labItem.other_charges_per_hour) : "");
                        const recomputeClient = (
                          bt: "percentage" | "fixed",
                          bv: string,
                          mt: "percentage" | "fixed",
                          mv: string,
                          ot: "percentage" | "fixed",
                          ov: string,
                        ) => {
                          const add = (t: "percentage" | "fixed", v: string) => {
                            const n = Number(v);
                            if (!Number.isFinite(n) || n <= 0) return 0;
                            return t === "percentage" ? (baseN * n) / 100 : n;
                          };
                          const tot = baseN + add(bt, bv) + add(mt, mv) + add(ot, ov);
                          return tot > 0 ? tot.toFixed(2) : "";
                        };
                        const clientStr =
                          r.clientCharge ??
                          (labItem?.client_charge_per_hour != null
                            ? String(labItem.client_charge_per_hour)
                            : labItem?.selling_price != null
                              ? String(labItem.selling_price)
                              : "");
                        const clientNum = Number(clientStr);
                        const hrsNum = Math.max(0, Number.parseFloat(r.quantity) || 0);
                        const labTotal = (Number.isFinite(clientNum) ? clientNum : 0) * hrsNum;

                        return (
                          <>
                            <LineItemsCell align="right" className="whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-400">
                              {hasBase ? `$ ${basePay.toFixed(2)}` : "—"}
                            </LineItemsCell>
                            <LineItemsCell align="right">
                              <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                                <NumericInput
                                  size="sm"
                                  maxDecimals={2}
                                  value={bVal}
                                  disabled={submitting || !labItem}
                                  aria-label="Benefit/hr"
                                  placeholder="0"
                                  onChange={(next) =>
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id
                                          ? {
                                              ...x,
                                              benefitCost: next,
                                              clientCharge: recomputeClient(bType, next, mType, mVal, oType, oVal),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                                />
                                <select
                                  aria-label="Benefit type"
                                  value={bType}
                                  disabled={submitting || !labItem}
                                  onChange={(e) => {
                                    const nt = e.target.value === "fixed" ? "fixed" : "percentage";
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id
                                          ? {
                                              ...x,
                                              benefitType: nt,
                                              clientCharge: recomputeClient(nt, bVal, mType, mVal, oType, oVal),
                                            }
                                          : x,
                                      ),
                                    );
                                  }}
                                  className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                >
                                  <option value="percentage">%</option>
                                  <option value="fixed">$</option>
                                </select>
                              </div>
                            </LineItemsCell>
                            <LineItemsCell align="right">
                              <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                                <NumericInput
                                  size="sm"
                                  maxDecimals={2}
                                  value={mVal}
                                  disabled={submitting || !labItem}
                                  aria-label="Margin/hr"
                                  placeholder="0"
                                  onChange={(next) =>
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id
                                          ? {
                                              ...x,
                                              marginCost: next,
                                              clientCharge: recomputeClient(bType, bVal, mType, next, oType, oVal),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                                />
                                <select
                                  aria-label="Margin type"
                                  value={mType}
                                  disabled={submitting || !labItem}
                                  onChange={(e) => {
                                    const nt = e.target.value === "fixed" ? "fixed" : "percentage";
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id
                                          ? {
                                              ...x,
                                              marginType: nt,
                                              clientCharge: recomputeClient(bType, bVal, nt, mVal, oType, oVal),
                                            }
                                          : x,
                                      ),
                                    );
                                  }}
                                  className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                >
                                  <option value="percentage">%</option>
                                  <option value="fixed">$</option>
                                </select>
                              </div>
                            </LineItemsCell>
                            <LineItemsCell align="right">
                              <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                                <NumericInput
                                  size="sm"
                                  maxDecimals={2}
                                  value={oVal}
                                  disabled={submitting || !labItem}
                                  aria-label="Other/hr"
                                  placeholder="0"
                                  onChange={(next) =>
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id
                                          ? {
                                              ...x,
                                              otherCost: next,
                                              clientCharge: recomputeClient(bType, bVal, mType, mVal, oType, next),
                                            }
                                          : x,
                                      ),
                                    )
                                  }
                                  className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                                />
                                <select
                                  aria-label="Other type"
                                  value={oType}
                                  disabled={submitting || !labItem}
                                  onChange={(e) => {
                                    const nt = e.target.value === "fixed" ? "fixed" : "percentage";
                                    setRows((prev) =>
                                      prev.map((x) =>
                                        x.id === r.id
                                          ? {
                                              ...x,
                                              otherType: nt,
                                              clientCharge: recomputeClient(bType, bVal, mType, mVal, nt, oVal),
                                            }
                                          : x,
                                      ),
                                    );
                                  }}
                                  className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                >
                                  <option value="percentage">%</option>
                                  <option value="fixed">$</option>
                                </select>
                              </div>
                            </LineItemsCell>
                            <LineItemsCell align="right">
                              <NumericInput
                                size="sm"
                                maxDecimals={2}
                                value={clientStr}
                                disabled={submitting || !labItem}
                                aria-label="Client Charge/hr"
                                onChange={(next) =>
                                  setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, clientCharge: next } : x)))
                                }
                                className="!h-8 w-full text-right tabular-nums"
                              />
                            </LineItemsCell>
                            <LineItemsCell align="center">
                              <NumericInput
                                size="sm"
                                maxDecimals={2}
                                value={r.quantity}
                                disabled={submitting}
                                aria-label={tModal("partInstallHours")}
                                onChange={(next) =>
                                  setRows((prev) =>
                                    prev.map((x) => (x.id === r.id ? { ...x, quantity: next, hoursAuto: false } : x)),
                                  )
                                }
                                className="!h-8 w-20 text-center tabular-nums"
                              />
                            </LineItemsCell>
                            <LineItemsCell align="right" className="whitespace-nowrap font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {labItem ? `$ ${labTotal.toFixed(2)}` : "—"}
                            </LineItemsCell>
                          </>
                        );
                      })()}
                      <LineItemsRemoveCell
                        label={tModal("removeComponent")}
                        disabled={submitting || (componentTab === "parts" && rows.length <= 1)}
                        onRemove={() => removeRow(r.id)}
                      />
                    </LineItemsRow>
                  ))}
                </LineItemsTable>
                <LineItemsAddBar>
                  <LineItemsAddButton
                    disabled={submitting}
                    onClick={() =>
                      setRows((prev) => [
                        ...prev,
                        { id: nextRowId(), child_item: "", quantity: "1", kind: componentTab },
                      ])
                    }
                  >
                    {componentTab === "labour" ? "Add labour" : tModal("addComponent")}
                  </LineItemsAddButton>
                </LineItemsAddBar>
                {(() => {
                  let subTotal = 0;
                  let discountTotal = 0;
                  let taxTotal = 0;
                  for (const r of rows) {
                    const it = itemById.get(r.child_item);
                    if (!it) continue;
                    const isLab = it.item_type === "service";
                    const q = Math.max(0, Number.parseFloat(r.quantity) || 0);
                    if (isLab) {
                      const rate = Number(r.clientCharge ?? it.client_charge_per_hour ?? it.selling_price) || 0;
                      subTotal += rate * q;
                      continue;
                    }
                    const sell = Number(r.sellingPrice ?? it.selling_price) || 0;
                    const lineSub = sell * q;
                    subTotal += lineSub;
                    const dVal = Number(r.discount) || 0;
                    const dAmt =
                      dVal > 0 ? (r.discountType === "fixed" ? dVal : (lineSub * dVal) / 100) : 0;
                    discountTotal += dAmt;
                    const afterDisc = Math.max(0, lineSub - dAmt);
                    const itemTax = it.sales_tax_code;
                    const defaultTaxId =
                      itemTax && typeof itemTax === "object" && itemTax.id != null
                        ? String(itemTax.id)
                        : typeof itemTax === "number"
                          ? String(itemTax)
                          : "";
                    const selTaxId = r.salesTaxCodeId !== undefined ? r.salesTaxCodeId : defaultTaxId;
                    const foundTax = selTaxId ? taxCodes.find((tc) => String(tc.id) === selTaxId) : undefined;
                    const tRate = foundTax
                      ? Number(foundTax.rate) || 0
                      : selTaxId && itemTax && typeof itemTax === "object" && itemTax.rate != null
                        ? Number(itemTax.rate) || 0
                        : 0;
                    if (tRate > 0) taxTotal += (afterDisc * tRate) / 100;
                  }
                  const extraDiscVal = Number(summaryDiscount) || 0;
                  const extraDiscAmt =
                    extraDiscVal > 0
                      ? summaryDiscountType === "fixed"
                        ? extraDiscVal
                        : (Math.max(0, subTotal - discountTotal) * extraDiscVal) / 100
                      : 0;
                  const totalDiscount = discountTotal + extraDiscAmt;
                  const grandTotal = Math.max(0, subTotal - totalDiscount) + taxTotal;
                  return (
                    <div className="flex flex-col gap-6 border-t border-slate-200 bg-white px-4 py-4 lg:flex-row lg:items-start lg:justify-between dark:border-slate-800 dark:bg-slate-950">
                      <div className="form-fixed-fields w-full min-w-0 lg:max-w-[30rem]">
                        <FormFieldRow cols="1">
                          <FieldGroup label={tModal("costPrice")} htmlFor={costId} required>
                            <MoneyInput
                              id={costId}
                              type="number"
                              inputMode="decimal"
                              value={cost}
                              onChange={(e) => {
                                costManualRef.current = true;
                                setCost(e.target.value);
                              }}
                              disabled={submitting}
                              min={0}
                              step="0.01"
                            />
                          </FieldGroup>
                          <FieldGroup label={tModal("sellingPrice")} htmlFor={sellId} required>
                            <MoneyInput
                              id={sellId}
                              type="number"
                              inputMode="decimal"
                              value={sell}
                              onChange={(e) => {
                                sellManualRef.current = true;
                                setSell(e.target.value);
                              }}
                              disabled={submitting}
                              min={0}
                              step="0.01"
                            />
                          </FieldGroup>
                        </FormFieldRow>
                      </div>
                      <div className="w-full max-w-md shrink-0 rounded-xl border border-slate-200/80 bg-slate-50/90 p-5 lg:ml-auto dark:border-slate-800 dark:bg-slate-900/60">
                        <div className="space-y-3.5 text-sm">
                          <div className="flex items-center justify-between gap-4">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">Sub Total</span>
                            <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              $ {subTotal.toFixed(2)}
                            </span>
                          </div>

                          <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-3">
                            <span className="text-slate-600 dark:text-slate-300">Discount</span>
                            <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                              <NumericInput
                                size="sm"
                                maxDecimals={2}
                                value={summaryDiscount}
                                disabled={submitting}
                                aria-label="Summary discount"
                                placeholder="0"
                                onChange={setSummaryDiscount}
                                className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                              />
                              <select
                                aria-label="Summary discount type"
                                value={summaryDiscountType}
                                disabled={submitting}
                                onChange={(e) =>
                                  setSummaryDiscountType(e.target.value === "fixed" ? "fixed" : "percentage")
                                }
                                className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                              >
                                <option value="percentage">%</option>
                                <option value="fixed">$</option>
                              </select>
                            </div>
                            <span className="min-w-[4.5rem] text-right tabular-nums text-slate-700 dark:text-slate-200">
                              {totalDiscount > 0 ? `- $ ${totalDiscount.toFixed(2)}` : "$ 0.00"}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-4">
                            <span className="text-slate-600 dark:text-slate-300">Tax</span>
                            <span className="tabular-nums text-slate-700 dark:text-slate-200">
                              $ {taxTotal.toFixed(2)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-3.5 dark:border-slate-700">
                            <span className="text-base font-bold text-slate-900 dark:text-slate-50">Total</span>
                            <span className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-50">
                              $ {grandTotal.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </LineItemsCard>
              {componentsInvalid ? <FieldErrorText>{tModal("atLeastOneComponentError")}</FieldErrorText> : null}
            </div>
          </form>
        )}
      </SurfaceShell>

      <UnitTypeFormModal
        open={unitTypeModalOpen}
        onClose={() => setUnitTypeModalOpen(false)}
        onSaved={handleUnitTypeCreated}
      />
      <InstallationTypeFormModal
        open={installationTypeModalOpen}
        onClose={() => setInstallationTypeModalOpen(false)}
        onSaved={handleInstallationTypeCreated}
      />
      <TaxCodeFormModal
        open={taxModalOpen}
        onClose={() => setTaxModalOpen(false)}
        onSaved={(created) => {
          setTaxCodes((prev) => [...prev, created]);
        }}
      />
    </div>
  );
}
