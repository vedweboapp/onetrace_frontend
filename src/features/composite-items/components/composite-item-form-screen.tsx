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
import { useQuickCreate } from "@/shared/hooks/use-quick-create";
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
import {
  CompositeLabourPriceCells,
  CompositePartPriceCells,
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
  const partColumns = React.useMemo(
    () =>
      compositePartColumns(
        {
          name: tModal("partName"),
          costPrice: tModal("partCostPrice"),
          sellPrice: tModal("partSellPrice"),
          markup: tModal("partMarkup"),
          quantity: tModal("componentQuantity"),
          installHours: tModal("partInstallHours"),
        },
        { nameRequired: true, mode: componentTab },
      ),
    [tModal, componentTab],
  );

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
            <FormFieldRow cols="2" from="md" className="gap-4">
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
            </FormFieldRow>
            <FormFieldRow cols="2" from="md" className="gap-4">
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
            </FormFieldRow>
            <FormFieldRow cols="2" from="md" className="gap-4">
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
            <div className="space-y-2">
              {itemsError ? <p className="text-sm text-amber-700 dark:text-amber-300">{itemsError}</p> : null}
              <LineItemsCard
                title={componentTab === "labour" ? "Labour" : tModal("components")}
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
                  minWidth="min-w-[46rem]"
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
                      {componentTab === "parts" ? (
                        <>
                          <CompositePartPriceCells item={itemById.get(r.child_item)} />
                          <LineItemsCell align="center">
                            <QtyStepper
                              value={Math.max(1, Number.parseInt(r.quantity, 10) || 1)}
                              disabled={submitting}
                              ariaLabel={tModal("componentQuantity")}
                              onChange={(n) =>
                                setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, quantity: String(n) } : x)))
                              }
                            />
                          </LineItemsCell>
                        </>
                      ) : (
                        <>
                          <CompositeLabourPriceCells item={itemById.get(r.child_item)} />
                          <LineItemsCell align="center">
                            <NumericInput
                              maxDecimals={2}
                              value={r.quantity}
                              disabled={submitting}
                              aria-label={tModal("partInstallHours")}
                              onChange={(next) =>
                                setRows((prev) =>
                                  prev.map((x) => (x.id === r.id ? { ...x, quantity: next, hoursAuto: false } : x)),
                                )
                              }
                              className="h-8 w-20 text-center tabular-nums"
                            />
                          </LineItemsCell>
                        </>
                      )}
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
              </LineItemsCard>
              {componentsInvalid ? <FieldErrorText>{tModal("atLeastOneComponentError")}</FieldErrorText> : null}
            </div>
            <div className="space-y-3">
              <FormFieldRow cols="2" from="md" className="gap-4">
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
            <FormSubsection title={tModal("attachments")}>
              <input
                ref={attachmentInputRef}
                type="file"
                multiple
                className="sr-only"
                disabled={submitting}
                onChange={(e) => onAttachmentFilesSelected(e.target.files)}
              />
              {visibleAttachments.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-slate-200/90 bg-white dark:border-slate-700 dark:bg-slate-950">
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleAttachments.map((draft) => {
                      const href = attachmentUrl(draft);
                      return (
                        <li
                          key={draft.key}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Paperclip className="size-4 shrink-0 text-slate-400" aria-hidden />
                            {href ? (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-w-0 truncate font-medium text-[color:var(--dash-accent,#2563eb)] underline-offset-2 hover:underline"
                              >
                                {attachmentLabel(draft)}
                              </a>
                            ) : (
                              <span className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                                {attachmentLabel(draft)}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => removeAttachment(draft.key)}
                            aria-label={tModal("removeAttachment")}
                            title={tModal("removeAttachment")}
                            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-red-500 transition hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="border-t border-slate-100 px-3.5 py-2 dark:border-slate-800">
                    <AppButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={submitting}
                      onClick={() => attachmentInputRef.current?.click()}
                      className="gap-1.5"
                    >
                      <Upload className="size-3.5" aria-hidden />
                      {tModal("addAttachments")}
                    </AppButton>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => attachmentInputRef.current?.click()}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-4 py-3.5 text-left transition hover:border-slate-300 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/40 dark:hover:border-slate-600"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--dash-accent,#111111)]/10 text-[color:var(--dash-accent,#111111)]">
                      <Upload className="size-4" aria-hidden />
                    </span>
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {tModal("addAttachments")}
                    </span>
                  </div>
                </button>
              )}
            </FormSubsection>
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
    </div>
  );
}
