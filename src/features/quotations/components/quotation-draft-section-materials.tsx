"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import {
  catalogSellingPriceNumber,
  parseItemSellingPrice,
} from "@/features/items/utils/item-selling-price.util";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import type { Group, GroupItemRef, GroupSubgroup } from "@/features/groups/types/group.types";
import { isSelectableParentGroup } from "@/features/groups/utils/group-parent-payload.util";
import type { QuotationDraftLine } from "@/features/quotations/types/quotation-draft.types";
import {
  QuotationDraftCompositeLines,
  QuotationDraftPriceTotalBar,
  type CompositeLineLabels,
} from "@/features/quotations/components/quotation-draft-composite-lines";
import { draftPinTotal } from "@/features/quotations/utils/quotation-draft-compute.util";
import { resolveQuotationDraftLineGroup } from "@/features/quotations/utils/quotation-draft-line-group.util";
import { newQuotationDraftId } from "@/features/quotations/utils/quotation-draft-id.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { AppButton, CheckmarkSelect, MoneyInput, NumericInput } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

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
  /** Breadcrumb trail for the parent section header (between heading and tabs). */
  onTrailChange?: (trail: MaterialsPickerTrail) => void;
};

type PickMode = "catalogue" | "direct";

/** Sentinel: pick items linked on the parent catalogue (not a subgroup). */
const GROUP_ITEMS_VALUE = "__group_items__";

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
  const onTrailChangeRef = React.useRef(onTrailChange);
  onTrailChangeRef.current = onTrailChange;

  const [mode, setMode] = React.useState<PickMode>("catalogue");
  const [groups, setGroups] = React.useState<Group[]>([]);
  const [catalogItems, setCatalogItems] = React.useState<Item[]>([]);
  const [groupId, setGroupId] = React.useState("");
  const [subgroupId, setSubgroupId] = React.useState("");
  const [activeGroup, setActiveGroup] = React.useState<Group | null>(null);
  const [activeSubgroup, setActiveSubgroup] = React.useState<Group | null>(null);
  const [loadingGroup, setLoadingGroup] = React.useState(false);
  const [loadingSubgroup, setLoadingSubgroup] = React.useState(false);
  const [pickedItemId, setPickedItemId] = React.useState("");
  const [quantity, setQuantity] = React.useState("1");
  const [unitPrice, setUnitPrice] = React.useState("");
  const pinsRef = React.useRef(pins);
  pinsRef.current = pins;
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;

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

  const groupOptions = React.useMemo(
    () => [
      { value: "", label: t("groupPickerSelectGroup") },
      ...parentGroups.map((g) => ({ value: String(g.id), label: g.name })),
    ],
    [parentGroups, t],
  );

  const subgroups: GroupSubgroup[] = React.useMemo(
    () => activeGroup?.subgroups ?? [],
    [activeGroup],
  );

  const subgroupOptions = React.useMemo(() => {
    const rows = [
      { value: "", label: t("groupPickerSelectSubgroup") },
      ...subgroups.map((sg) => ({
        value: String(sg.id),
        label: sg.name,
      })),
    ];
    const groupItemCount = activeGroup?.items?.length ?? 0;
    if (groupItemCount > 0) {
      rows.splice(1, 0, {
        value: GROUP_ITEMS_VALUE,
        label: t("groupPickerGroupItemsOption", { count: groupItemCount }),
      });
    }
    return rows;
  }, [activeGroup?.items?.length, subgroups, t]);

  const catalogueItemRefs: GroupItemRef[] = React.useMemo(() => {
    if (!activeGroup) return [];
    if (subgroupId === GROUP_ITEMS_VALUE) return activeGroup.items ?? [];
    if (activeSubgroup) return activeSubgroup.items ?? [];
    // No subgroups → use items on the selected catalogue entry.
    if (subgroups.length === 0) return activeGroup.items ?? [];
    return [];
  }, [activeGroup, activeSubgroup, subgroupId, subgroups.length]);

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

  const directItemOptions = React.useMemo(
    () => [
      { value: "", label: t("selectItem") },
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
      unitPrice: t("unitPrice"),
      lineTotal: t("lineTotal"),
    }),
    [t],
  );

  const materialsTotal = pins.reduce((acc, ln) => acc + draftPinTotal(ln), 0);
  const qtyValue = parseQty(quantity);
  const unitValue = parseItemSellingPrice(unitPrice);
  const lineTotal = qtyValue * (unitValue > 0 ? unitValue : 0);

  const needsSubgroupPick = mode === "catalogue" && Boolean(activeGroup) && subgroups.length > 0;
  const catalogueReady =
    mode === "catalogue" &&
    Boolean(activeGroup) &&
    (!needsSubgroupPick || subgroupId !== "") &&
    !loadingGroup &&
    !loadingSubgroup;
  const canSave =
    !saving &&
    Boolean(pickedItemId) &&
    (mode === "direct" || catalogueReady);

  function resetItemForm() {
    setPickedItemId("");
    setUnitPrice("");
    setQuantity("1");
  }

  function resetCatalogueBranch() {
    setSubgroupId("");
    setActiveSubgroup(null);
    resetItemForm();
  }

  const goToRoot = React.useCallback(() => {
    setGroupId("");
    setActiveGroup(null);
    setSubgroupId("");
    setActiveSubgroup(null);
    setPickedItemId("");
    setUnitPrice("");
    setQuantity("1");
  }, []);

  const goToGroup = React.useCallback(() => {
    setSubgroupId("");
    setActiveSubgroup(null);
    setPickedItemId("");
    setUnitPrice("");
    setQuantity("1");
  }, []);

  React.useEffect(() => {
    const report = onTrailChangeRef.current;
    if (!report) return;
    if (mode !== "catalogue" || !activeGroup) {
      report(null);
      return;
    }
    const subgroupName =
      subgroupId && subgroupId !== GROUP_ITEMS_VALUE
        ? activeSubgroup?.name ??
          subgroups.find((sg) => String(sg.id) === subgroupId)?.name
        : undefined;
    report({
      groupName: activeGroup.name,
      subgroupName,
      onGoRoot: goToRoot,
      onGoGroup: subgroupName ? goToGroup : undefined,
    });
  }, [
    mode,
    activeGroup,
    activeSubgroup,
    subgroupId,
    subgroups,
    goToRoot,
    goToGroup,
  ]);

  React.useEffect(() => {
    return () => {
      onTrailChangeRef.current?.(null);
    };
  }, []);

  async function handleGroupChange(nextId: string) {
    setGroupId(nextId);
    resetCatalogueBranch();
    setActiveGroup(null);
    if (!nextId) return;
    setLoadingGroup(true);
    try {
      const detail = await fetchGroup(Number.parseInt(nextId, 10));
      setActiveGroup(detail);
      // No subgroups → items are on the group itself; no extra step.
      if ((detail.subgroups?.length ?? 0) === 0) {
        setSubgroupId("");
      }
    } catch {
      setActiveGroup(null);
    } finally {
      setLoadingGroup(false);
    }
  }

  async function handleSubgroupChange(nextId: string) {
    setSubgroupId(nextId);
    resetItemForm();
    setActiveSubgroup(null);
    if (!nextId || nextId === GROUP_ITEMS_VALUE) return;
    setLoadingSubgroup(true);
    try {
      // Nested subgroup payloads often omit items — load the subgroup record.
      const detail = await fetchGroup(Number.parseInt(nextId, 10));
      setActiveSubgroup(detail);
    } catch {
      setActiveSubgroup(null);
    } finally {
      setLoadingSubgroup(false);
    }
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

  function handlePickDirectItem(nextId: string) {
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

    if (mode === "catalogue") {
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
    const groupIdForLine =
      mode === "catalogue"
        ? subgroupId && subgroupId !== GROUP_ITEMS_VALUE
          ? subgroupId
          : groupId
        : "";
    const groupLookup = resolveQuotationDraftLineGroup(groupIdForLine, {
      groups: [
        ...groups,
        ...(activeGroup ? [{ id: activeGroup.id, name: activeGroup.name }] : []),
        ...(activeSubgroup ? [{ id: activeSubgroup.id, name: activeSubgroup.name }] : []),
      ],
      optionLabelById: Object.fromEntries(
        groupOptions.filter((o) => o.value).map((o) => [o.value, o.label]),
      ),
    });

    onChangeRef.current([
      ...pinsRef.current,
      {
        id: newQuotationDraftId("line"),
        pin_id: null,
        composite_item_id: id,
        name,
        quantity: qty,
        selling_price: unit,
        is_composite: isComposite,
        ...groupLookup,
        pin_count: 1,
      },
    ]);
    resetItemForm();
  }

  if (!showAddForm && pins.length === 0) return null;

  const showItemSelect =
    mode === "direct" ||
    (catalogueReady && (catalogueItemRefs.length > 0 || !loadingSubgroup));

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
                { id: "catalogue" as const, label: t("itemPickModeCatalogue") },
                { id: "direct" as const, label: t("itemPickModeDirect") },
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
                    if (tab.id === "direct") {
                      onTrailChangeRef.current?.(null);
                    }
                  }}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium transition",
                    active
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {mode === "catalogue" ? (
            <div className="grid max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2">
              <CheckmarkSelect
                id={`${formId}-group`}
                portaled
                searchable
                listLabel={t("groupPickerSelectGroup")}
                options={groupOptions}
                value={groupId}
                emptyLabel={t("groupPickerSelectGroup")}
                disabled={saving || loadingGroup}
                onChange={(value) => void handleGroupChange(value)}
                className="w-full"
              />

              {activeGroup && subgroups.length > 0 ? (
                <CheckmarkSelect
                  id={`${formId}-subgroup`}
                  portaled
                  searchable
                  listLabel={t("groupPickerSelectSubgroup")}
                  options={subgroupOptions}
                  value={subgroupId}
                  emptyLabel={t("groupPickerSelectSubgroup")}
                  disabled={saving || loadingGroup || loadingSubgroup}
                  onChange={(value) => void handleSubgroupChange(value)}
                  className="w-full"
                />
              ) : null}
            </div>
          ) : null}

          {!groupId && mode === "catalogue" ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("groupPickerSelectGroupHint")}</p>
          ) : null}

          {loadingGroup || loadingSubgroup ? (
            <div className="max-w-4xl space-y-2">
              <div className="h-9 animate-pulse rounded-md bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : null}

          {mode === "catalogue" &&
          activeGroup &&
          subgroups.length > 0 &&
          !subgroupId &&
          !loadingGroup ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t("groupPickerSelectSubgroupHint")}
            </p>
          ) : null}

          {showItemSelect ? (
            <div className="space-y-2">
              <div className="flex max-w-4xl min-w-0 flex-row flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1 sm:min-w-[14rem]">
                  <CheckmarkSelect
                    id={`${formId}-item`}
                    portaled
                    searchable
                    listLabel={t("selectItem")}
                    options={mode === "direct" ? directItemOptions : catalogueItemOptions}
                    value={pickedItemId}
                    emptyLabel={t("selectItem")}
                    disabled={
                      saving ||
                      (mode === "catalogue"
                        ? catalogueItemRefs.length === 0
                        : catalogItems.length === 0)
                    }
                    onChange={mode === "direct" ? handlePickDirectItem : handlePickCatalogueItem}
                    className="w-full"
                  />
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
                    className={cn(
                      "flex h-9 items-center justify-end rounded-md border border-slate-200 bg-slate-50 px-2.5 text-sm tabular-nums text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200",
                    )}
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

              {mode === "catalogue" &&
              catalogueReady &&
              catalogueItemRefs.length === 0 &&
              !loadingSubgroup ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t("noItems")}</p>
              ) : null}
            </div>
          ) : null}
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
        readOnly={readOnly}
      />

      {pins.length === 0 ? (
        showAddForm ? <p className="text-sm text-slate-500 dark:text-slate-400">{t("emptyLines")}</p> : null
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
