"use client";

import * as React from "react";
import { ChevronRight, Search, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import {
  catalogSellingPriceNumber,
  parseItemSellingPrice,
} from "@/features/items/utils/item-selling-price.util";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import type { Group, GroupItemRef } from "@/features/groups/types/group.types";
import { isSelectableParentGroup } from "@/features/groups/utils/group-parent-payload.util";
import type { QuotationDraftLine } from "@/features/quotations/types/quotation-draft.types";
import {
  QuotationDraftCompositeLines,
  QuotationDraftPriceTotalBar,
  type CompositeLineLabels,
  type CompositeLinePricingPatch,
} from "@/features/quotations/components/quotation-draft-composite-lines";
import { draftPinTotal } from "@/features/quotations/utils/quotation-draft-compute.util";
import { resolveQuotationDraftLineGroup } from "@/features/quotations/utils/quotation-draft-line-group.util";
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";
import { newQuotationDraftId } from "@/features/quotations/utils/quotation-draft-id.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { AppButton, CheckmarkSelect, MoneyInput, NumericInput } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

/** @deprecated Kept for callers; path UI now lives inside the picker. */
export type MaterialsPickerTrail = {
  groupName: string;
  subgroupName?: string;
  onGoRoot: () => void;
  onGoGroup?: () => void;
} | null;

type Props = {
  pins: QuotationDraftLine[];
  readOnly?: boolean;
  saving?: boolean;
  onChange: (next: QuotationDraftLine[]) => void;
  /** When false, only the added goods lines are shown. */
  showAddForm?: boolean;
  /** Ignored — path breadcrumb is rendered inside the picker. */
  onTrailChange?: (trail: MaterialsPickerTrail) => void;
};

type PickMode = "search" | "browse";

/** Sentinel: pick items linked on the current path node (not a child subgroup). */
const NODE_ITEMS_VALUE = "__node_items__";

type PathNode = {
  id: number;
  name: string;
  detail: Group | null;
};

function parseQty(raw: string): number {
  const n = Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(n) || n <= 0) return 1;
  return n;
}

function itemLabel(ref: GroupItemRef, catalog?: Item): string {
  return (
    (typeof ref.item_name === "string" && ref.item_name.trim()) ||
    catalog?.name?.trim() ||
    `#${ref.item}`
  );
}

function itemUnitPrice(ref: GroupItemRef, catalog?: Item, override?: string): number {
  const fromOverride = parseItemSellingPrice(override);
  if (fromOverride > 0) return fromOverride;
  const fromGroup = parseItemSellingPrice(ref.item_selling_price ?? ref.selling_price);
  if (fromGroup > 0) return fromGroup;
  return catalogSellingPriceNumber(catalog);
}

function isGoodsOrPrebuild(row: Item): boolean {
  if (row.is_composite) return true;
  return resolveItemType(row.item_type) !== "service";
}

export function QuotationDraftSectionMaterials({
  pins,
  readOnly = false,
  saving = false,
  onChange,
  showAddForm = true,
  onTrailChange,
}: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";
  const formId = React.useId();

  const [mode, setMode] = React.useState<PickMode>("search");
  const [groups, setGroups] = React.useState<Group[]>([]);
  const [catalogItems, setCatalogItems] = React.useState<Item[]>([]);
  /** Browse path: root group → nested subgroups. */
  const [path, setPath] = React.useState<PathNode[]>([]);
  /** When true, item list comes from the tip node (even if it also has subgroups). */
  const [pickNodeItems, setPickNodeItems] = React.useState(false);
  const [loadingNode, setLoadingNode] = React.useState(false);
  const [branchSelect, setBranchSelect] = React.useState("");
  const [pickedItemId, setPickedItemId] = React.useState("");
  const [quantity, setQuantity] = React.useState("1");
  const [unitPrice, setUnitPrice] = React.useState("");
  const pinsRef = React.useRef(pins);
  pinsRef.current = pins;
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;

  // Clear legacy header trail so Scope & pricing / G001 no longer sits above tabs.
  React.useEffect(() => {
    onTrailChange?.(null);
  }, [onTrailChange]);

  React.useEffect(() => {
    if (readOnly) return;
    let cancelled = false;
    (async () => {
      try {
        const [gRes, iRes] = await Promise.all([
          fetchGroupsPage(1, 20, { dropdown: true }),
          fetchItemsPage(1, 20, { isActive: true, dropdown: true }),
        ]);
        if (cancelled) return;
        setGroups(gRes.items);
        setCatalogItems(iRes.items.filter(isGoodsOrPrebuild));
      } catch {
        if (!cancelled) {
          setGroups([]);
          setCatalogItems([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [readOnly]);

  const parentGroups = React.useMemo(
    () => groups.filter((g) => isSelectableParentGroup(g)),
    [groups],
  );

  const tip = path.length > 0 ? path[path.length - 1]! : null;
  const tipSubgroups = tip?.detail?.subgroups ?? [];
  const tipHasSubgroups = tipSubgroups.length > 0;

  const showItemList =
    mode === "browse" && tip != null && (!tipHasSubgroups || pickNodeItems) && !loadingNode;

  const catalogueItemRefs: GroupItemRef[] = React.useMemo(() => {
    if (mode !== "browse" || !tip?.detail) return [];
    if (!tipHasSubgroups || pickNodeItems) return tip.detail.items ?? [];
    return [];
  }, [mode, tip, tipHasSubgroups, pickNodeItems]);

  const rootGroupOptions = React.useMemo(
    () => [
      { value: "", label: t("groupPickerSelectGroup") },
      ...parentGroups.map((g) => ({ value: String(g.id), label: g.name })),
    ],
    [parentGroups, t],
  );

  const branchOptions = React.useMemo(() => {
    if (!tip?.detail) return [];
    const rows: { value: string; label: string }[] = [
      { value: "", label: t("groupPickerSelectNext") },
    ];
    const itemCount = tip.detail.items?.length ?? 0;
    if (itemCount > 0) {
      rows.push({
        value: NODE_ITEMS_VALUE,
        label: t("groupPickerNodeItemsOption", { name: tip.name, count: itemCount }),
      });
    }
    for (const sg of tipSubgroups) {
      rows.push({ value: String(sg.id), label: sg.name });
    }
    return rows;
  }, [tip, tipSubgroups, t]);

  const catalogueItemOptions = React.useMemo(
    () => [
      { value: "", label: t("selectItem") },
      ...catalogueItemRefs.map((ref) => ({
        value: String(ref.item),
        label: itemLabel(ref),
      })),
    ],
    [catalogueItemRefs, t],
  );

  const searchItemOptions = React.useMemo(
    () => [
      { value: "", label: t("searchItemPlaceholder") },
      ...catalogItems.map((row) => ({
        value: String(row.id),
        label: row.name?.trim() || `#${row.id}`,
      })),
    ],
    [catalogItems, t],
  );

  const labels = React.useMemo<CompositeLineLabels>(
    () => ({
      duplicateLine: t("duplicateLine"),
      removeLine: t("removeLine"),
      rowActions: t("rowActions"),
      description: t("partsLabourColDescription"),
      time: t("partsLabourColTime"),
      costPrice: t("partsLabourColCostPrice"),
      markup: t("partsLabourColMarkup"),
      unitPrice: t("partsLabourColSellPrice"),
      lineTotal: t("lineTotal"),
      quantity: t("qty"),
    }),
    [t],
  );

  const materialsTotal = pins.reduce((acc, ln) => acc + draftPinTotal(ln), 0);
  const qtyValue = parseQty(quantity);
  const unitValue = parseItemSellingPrice(unitPrice);
  const lineTotal = qtyValue * (unitValue > 0 ? unitValue : 0);

  const canSave =
    !saving &&
    Boolean(pickedItemId) &&
    (mode === "search" || showItemList);

  function resetItemForm() {
    setPickedItemId("");
    setUnitPrice("");
    setQuantity("1");
  }

  function clearBrowse() {
    setPath([]);
    setPickNodeItems(false);
    setBranchSelect("");
    resetItemForm();
  }

  function truncatePathTo(index: number) {
    setPath((prev) => prev.slice(0, index + 1));
    setPickNodeItems(false);
    setBranchSelect("");
    resetItemForm();
  }

  async function loadAndPush(id: number, name: string, replaceFromIndex?: number) {
    setLoadingNode(true);
    setPickNodeItems(false);
    setBranchSelect("");
    resetItemForm();
    try {
      const detail = await fetchGroup(id);
      const node: PathNode = {
        id: detail.id,
        name: detail.name?.trim() || name,
        detail,
      };
      setPath((prev) => {
        const base =
          typeof replaceFromIndex === "number" ? prev.slice(0, replaceFromIndex) : prev;
        return [...base, node];
      });
      // Leaf with only items → go straight to item pick.
      if ((detail.subgroups?.length ?? 0) === 0) {
        setPickNodeItems(true);
      }
    } catch {
      /* keep prior path */
    } finally {
      setLoadingNode(false);
    }
  }

  async function handleRootGroupChange(nextId: string) {
    if (!nextId) {
      clearBrowse();
      return;
    }
    const label = parentGroups.find((g) => String(g.id) === nextId)?.name ?? nextId;
    await loadAndPush(Number.parseInt(nextId, 10), label, 0);
  }

  async function handleBranchChange(nextId: string) {
    setBranchSelect(nextId);
    if (!nextId) {
      setPickNodeItems(false);
      resetItemForm();
      return;
    }
    if (nextId === NODE_ITEMS_VALUE) {
      setPickNodeItems(true);
      resetItemForm();
      return;
    }
    const sg = tipSubgroups.find((row) => String(row.id) === nextId);
    await loadAndPush(Number.parseInt(nextId, 10), sg?.name ?? nextId);
  }

  function handlePickCatalogueItem(nextId: string) {
    setPickedItemId(nextId);
    if (!nextId) {
      setUnitPrice("");
      return;
    }
    const id = Number.parseInt(nextId, 10);
    const ref = catalogueItemRefs.find((row) => row.item === id);
    const catalog = catalogItems.find((row) => row.id === id);
    if (!ref && !catalog) {
      setUnitPrice("");
      return;
    }
    const price = ref ? itemUnitPrice(ref, catalog) : catalogSellingPriceNumber(catalog);
    setUnitPrice(price > 0 ? String(price) : "");
  }

  function handlePickSearchItem(nextId: string) {
    setPickedItemId(nextId);
    if (!nextId) {
      setUnitPrice("");
      return;
    }
    const id = Number.parseInt(nextId, 10);
    const catalog = catalogItems.find((row) => row.id === id);
    const price = catalogSellingPriceNumber(catalog);
    setUnitPrice(price > 0 ? String(price) : "");
  }

  function addSelectedLine() {
    if (!pickedItemId) return;
    const id = Number.parseInt(pickedItemId, 10);
    if (!Number.isFinite(id) || id <= 0) return;

    const catalog = catalogItems.find((row) => row.id === id);
    let name = catalog?.name?.trim() || `#${id}`;
    let unit = catalogSellingPriceNumber(catalog);
    let isComposite = Boolean(catalog?.is_composite);

    if (mode === "browse") {
      const ref = catalogueItemRefs.find((row) => row.item === id);
      if (!ref && !catalog) return;
      if (ref) {
        name = itemLabel(ref, catalog);
        unit = itemUnitPrice(ref, catalog, unitPrice);
      } else {
        unit = parseItemSellingPrice(unitPrice) || unit;
      }
    } else {
      unit = parseItemSellingPrice(unitPrice) || unit;
    }

    const qty = parseQty(quantity);
    const groupIdForLine = mode === "browse" && tip ? String(tip.id) : "";
    const groupLookup = resolveQuotationDraftLineGroup(groupIdForLine, {
      groups: [
        ...groups,
        ...path.map((n) => ({ id: n.id, name: n.name })),
      ],
      optionLabelById: Object.fromEntries(path.map((n) => [String(n.id), n.name])),
    });
    const pricing = quotationDraftLineCatalogPricing(catalog, unit);

    onChangeRef.current([
      ...pinsRef.current,
      {
        id: newQuotationDraftId("line"),
        pin_id: null,
        composite_item_id: id,
        name,
        quantity: qty,
        selling_price: pricing.sellingPrice,
        cost_price: pricing.costPrice,
        markup_percentage: pricing.markupPercentage,
        default_markup: pricing.defaultMarkup,
        installation_hours: pricing.installationHours,
        is_composite: isComposite,
        ...groupLookup,
        pin_count: 1,
      },
    ]);
    resetItemForm();
  }

  if (!showAddForm && pins.length === 0) return null;

  const lineFields = (
    <div className="flex min-w-0 flex-row flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 basis-[12rem] sm:min-w-[14rem]">
        {mode === "search" ? (
          <CheckmarkSelect
            id={`${formId}-search-item`}
            portaled
            searchable
            listLabel={t("searchItemPlaceholder")}
            options={searchItemOptions}
            value={pickedItemId}
            emptyLabel={t("searchItemPlaceholder")}
            disabled={saving || catalogItems.length === 0}
            onChange={handlePickSearchItem}
            className="w-full"
          />
        ) : (
          <CheckmarkSelect
            id={`${formId}-browse-item`}
            portaled
            searchable
            listLabel={t("selectItem")}
            options={catalogueItemOptions}
            value={pickedItemId}
            emptyLabel={t("selectItem")}
            disabled={saving || catalogueItemRefs.length === 0}
            onChange={handlePickCatalogueItem}
            className="w-full"
          />
        )}
      </div>
      <div className="w-[6.5rem] shrink-0 sm:w-28">
        <NumericInput
          integer
          value={quantity}
          onChange={setQuantity}
          disabled={saving}
          aria-label={t("qty")}
          placeholder={t("qty")}
          className="w-full"
        />
      </div>
      <div className="w-[7.5rem] shrink-0 sm:w-32">
        <MoneyInput
          size="sm"
          value={unitPrice}
          onChange={(e) => setUnitPrice(e.target.value)}
          disabled={saving || !pickedItemId}
          aria-label={t("unitPrice")}
          placeholder={t("unitPrice")}
          className="w-full"
          min={0}
          step="0.01"
        />
      </div>
      <div className="w-[7.5rem] shrink-0 sm:w-32">
        <div
          className="flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200"
          aria-label={t("lineTotal")}
          title={t("lineTotal")}
        >
          {formatMoneyDisplay(lineTotal, loc)}
        </div>
      </div>
      <AppButton
        type="button"
        variant="secondary"
        size="sm"
        disabled={!canSave}
        onClick={addSelectedLine}
      >
        {t("saveComposite")}
      </AppButton>
    </div>
  );

  return (
    <div className="space-y-3">
      {!readOnly && showAddForm ? (
        <div className="w-full min-w-0 space-y-3">
          <div
            role="tablist"
            aria-label={t("itemPickModeAria")}
            className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900/60"
          >
            {(
              [
                { id: "search" as const, label: t("itemPickModeSearch") },
                { id: "browse" as const, label: t("itemPickModeCatalogue") },
              ] as const
            ).map((tab) => {
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={saving}
                  onClick={() => {
                    setMode(tab.id);
                    resetItemForm();
                    if (tab.id === "search") {
                      setBranchSelect("");
                    }
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition",
                    active
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                  )}
                >
                  {tab.id === "search" ? <Search className="size-3.5 shrink-0" aria-hidden /> : null}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {mode === "search" ? (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950/40">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t("searchItemHint")}</p>
              {lineFields}
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950/40">
              {path.length > 0 ? (
                <nav
                  aria-label={t("groupPickerBreadcrumbAria")}
                  className="flex flex-wrap items-center gap-1 text-xs"
                >
                  <button
                    type="button"
                    disabled={saving || loadingNode}
                    onClick={clearBrowse}
                    className="rounded px-1.5 py-0.5 font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  >
                    {t("groupPickerCatalogueRoot")}
                  </button>
                  {path.map((node, index) => {
                    const isLast = index === path.length - 1 && !pickNodeItems;
                    return (
                      <React.Fragment key={node.id}>
                        <ChevronRight className="size-3 shrink-0 text-slate-400" aria-hidden />
                        <button
                          type="button"
                          disabled={saving || loadingNode || isLast}
                          onClick={() => truncatePathTo(index)}
                          className={cn(
                            "max-w-[10rem] truncate rounded px-1.5 py-0.5 transition",
                            isLast
                              ? "font-semibold text-slate-800 dark:text-slate-100"
                              : "font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100",
                          )}
                          aria-current={isLast ? "page" : undefined}
                        >
                          {node.name}
                        </button>
                      </React.Fragment>
                    );
                  })}
                  {pickNodeItems && tip ? (
                    <>
                      <ChevronRight className="size-3 shrink-0 text-slate-400" aria-hidden />
                      <span className="rounded px-1.5 py-0.5 font-semibold text-slate-800 dark:text-slate-100">
                        {t("groupPickerItemsCrumb")}
                      </span>
                    </>
                  ) : null}
                  <button
                    type="button"
                    disabled={saving || loadingNode}
                    onClick={clearBrowse}
                    className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    aria-label={t("groupPickerClearPath")}
                  >
                    <X className="size-3.5" aria-hidden />
                    {t("groupPickerClearPath")}
                  </button>
                </nav>
              ) : null}

              {path.length === 0 ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t("groupPickerBrowseHint")}
                  </p>
                  <CheckmarkSelect
                    id={`${formId}-root-group`}
                    portaled
                    searchable
                    listLabel={t("groupPickerSelectGroup")}
                    options={rootGroupOptions}
                    value=""
                    emptyLabel={t("groupPickerSelectGroup")}
                    disabled={saving || loadingNode}
                    onChange={(value) => void handleRootGroupChange(value)}
                    className="w-full max-w-md"
                  />
                </div>
              ) : null}

              {loadingNode ? (
                <div className="h-9 max-w-md animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />
              ) : null}

              {tip && tipHasSubgroups && !pickNodeItems && !loadingNode ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t("groupPickerSelectNextHint")}
                  </p>
                  <CheckmarkSelect
                    id={`${formId}-branch`}
                    portaled
                    searchable
                    listLabel={t("groupPickerSelectNext")}
                    options={branchOptions}
                    value={branchSelect}
                    emptyLabel={t("groupPickerSelectNext")}
                    disabled={saving}
                    onChange={(value) => void handleBranchChange(value)}
                    className="w-full max-w-md"
                  />
                </div>
              ) : null}

              {showItemList && mode === "browse" ? (
                <div className="space-y-2">
                  {catalogueItemRefs.length === 0 && !loadingNode ? (
                    <p className="text-sm text-slate-500 dark:text-slate-400">{t("noItems")}</p>
                  ) : (
                    lineFields
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      <QuotationDraftCompositeLines
        hideWhenEmpty
        pins={pins}
        saving={saving}
        locale={loc}
        labels={labels}
        onDuplicateLine={(li) => {
          const current = pinsRef.current;
          const line = current[li];
          if (!line) return;
          onChangeRef.current([
            ...current.slice(0, li + 1),
            { ...line, id: newQuotationDraftId("line"), pin_count: 1, quantity: 1 },
            ...current.slice(li + 1),
          ]);
        }}
        onRemoveLines={(indices) => {
          const drop = new Set(indices);
          onChangeRef.current(pinsRef.current.filter((_, i) => !drop.has(i)));
        }}
        onQuantityChange={(lineIndices, quantity) => {
          const qty = quantity > 0 ? quantity : 1;
          const current = pinsRef.current;
          const first = lineIndices[0];
          if (first == null || !current[first]) return;
          const drop = new Set(lineIndices.slice(1));
          onChangeRef.current(
            current
              .map((line, index) => (index === first ? { ...line, quantity: qty } : line))
              .filter((_, index) => !drop.has(index)),
          );
        }}
        onPricingChange={(lineIndices: number[], patch: CompositeLinePricingPatch) => {
          const touch = new Set(lineIndices);
          onChangeRef.current(
            pinsRef.current.map((line, index) => (touch.has(index) ? { ...line, ...patch } : line)),
          );
        }}
        readOnly={readOnly}
      />

      {pins.length === 0 ? (
        showAddForm ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t("emptyLines")}</p>
        ) : null
      ) : (
        <QuotationDraftPriceTotalBar
          label={t("materialsTotal")}
          amount={materialsTotal}
          locale={loc}
          showMenuSpacer={!readOnly}
        />
      )}
    </div>
  );
}
