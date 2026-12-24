"use client";

import * as React from "react";
import { FolderTree, Package } from "lucide-react";
import { InlineEditCell } from "@/shared/components/layout/inline-edit-cell";
import { useTranslations } from "next-intl";
import {
  DetailEntityLink,
  DetailRelatedSection,
  DetailSystemMetadataSection,
  entityNameLinkClassName,
} from "@/shared/components/entity";
import { fetchCompositeItemsPage } from "@/features/composite-items/api/composite-item.api";
import { CompositeLabourPriceCells } from "@/features/composite-items/components/composite-part-cells";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { fetchItem, fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import { parseItemNumber } from "@/features/items/utils/item-pricing.util";
import { createGroup, updateGroup } from "@/features/groups/api/group.api";
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";
import { ItemSourceSearch, type ItemSourcePick } from "@/features/items/components/item-source-search";
import { GroupAddSubgroupModal } from "@/features/groups/components/group-add-subgroup-modal";
import type { Group, GroupItemRef, GroupSubgroup } from "@/features/groups/types/group.types";
import {
  GROUP_ABBREVIATION_MAX_LENGTH,
  normalizeGroupAbbreviation,
} from "@/features/groups/utils/group-composite-rows.util";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { pushGroupNavTrail } from "@/features/groups/utils/group-breadcrumb.util";
import { useRouter } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { cn } from "@/core/utils/http.util";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { DetailEditableField } from "@/shared/components/layout/detail-editable-field";
import { useDetailPatch } from "@/shared/hooks/use-entity-detail-screen";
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
  detailPageStackClassName,
} from "@/shared/components/layout/detail-metric-card";
import {
  AppButton,
  CheckmarkSelect,
  DashboardEmptyState,
  LineItemsAddBar,
  LineItemsAddButton,
  LineItemsCard,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
} from "@/shared/ui";
import { surfaceInputClassName } from "@/shared/ui/field-primitives";

function formatLinkedItemLabel(name: string, abbreviation?: string | null) {
  const abbr = abbreviation?.trim();
  if (!abbr) return name;
  return (
    <>
      {name}
      <span className="font-normal text-slate-500 dark:text-slate-400"> ({abbr})</span>
    </>
  );
}

export type GroupLinkedItemAddPayload = {
  itemId: number;
  name: string;
  unitPrice: number;
  costPrice?: number;
  markupPercentage?: number;
  defaultMarkup?: number;
  installationHours?: number;
  isComposite: boolean;
  groupId: number;
  groupName: string;
};

export function GroupDetailBody({
  detail,
  dateFmt,
  onSaved,
  onOpenSubgroup,
  onAddLinkedItem,
  onAddManyLinkedItems,
  addActionLabel,
  embedded = false,
}: {
  /** Quote pick-list mode: no overview card, plain item names, inline Add. */
  embedded?: boolean;
  detail: Group;
  dateFmt: Intl.DateTimeFormat;
  /** Refresh detail after a successful quick-edit PATCH. */
  onSaved?: () => void;
  /** When set, subgroup open stays in-host (quote embed) instead of router.push. */
  onOpenSubgroup?: (id: number, name: string) => void;
  onAddLinkedItem?: (payload: GroupLinkedItemAddPayload) => void;
  onAddManyLinkedItems?: (payloads: GroupLinkedItemAddPayload[]) => void;
  addActionLabel?: string;
}) {
  const t = useTranslations("Dashboard.groups");
  const tMeta = useTranslations("Dashboard.common.detail");
  const tActions = useTranslations("Dashboard.common.actions");
  const tDraft = useTranslations("Dashboard.quotations.draft");
  const router = useRouter();
  const { formatMoneyValue: moneyDisplay } = useOrgCurrency();
  const linkedItems = detail.items ?? [];
  const subgroups = detail.subgroups ?? [];
  const [compositeById, setCompositeById] = React.useState<Map<number, CompositeItem>>(new Map());
  const [itemById, setItemById] = React.useState<Map<number, Item>>(new Map());
  const detailedItemIdsRef = React.useRef<Set<number>>(new Set());
  const [partTab, setPartTab] = React.useState<"parts" | "labour">("parts");
  const [addSubgroupOpen, setAddSubgroupOpen] = React.useState(false);
  const [subgroupDraftOpen, setSubgroupDraftOpen] = React.useState(false);
  const [subgroupName, setSubgroupName] = React.useState("");
  const [addingSubgroup, setAddingSubgroup] = React.useState(false);
  const [addingPart, setAddingPart] = React.useState(false);
  const [draftPartIds, setDraftPartIds] = React.useState<string[]>([]);
  const [draftLabourIds, setDraftLabourIds] = React.useState<string[]>([]);
  const [draftEntries, setDraftEntries] = React.useState<Record<string, { itemId: string; abbreviation: string }>>({});
  const draftSeqRef = React.useRef(1);
  const [selectedLinkedIds, setSelectedLinkedIds] = React.useState<Set<number>>(() => new Set());

  React.useEffect(() => {
    setSelectedLinkedIds(new Set());
  }, [detail.id]);

  const patchField = useDetailPatch(
    (body: Parameters<typeof updateGroup>[1]) => updateGroup(detail.id, body),
    { success: t("modal.updatedToast"), error: t("detailLoadError") },
    onSaved,
  );

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [compRes, itemsRes] = await Promise.all([
          fetchCompositeItemsPage(1, 100, { dropdown: true }),
          fetchItemsPage(1, 100, { isComposite: false, dropdown: true }),
        ]);
        if (cancelled) return;
        setCompositeById(new Map(compRes.items.map((it) => [it.id, it])));
        setItemById((prev) => {
          const next = new Map(prev);
          for (const it of itemsRes.items) {
            const existing = next.get(it.id);
            next.set(it.id, existing ? { ...it, ...existing } : it);
          }
          return next;
        });
      } catch {
        if (!cancelled) setCompositeById(new Map());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detail.id, linkedItems.length]);

  React.useEffect(() => {
    let cancelled = false;
    for (const entry of linkedItems) {
      if (compositeById.has(entry.item) || detailedItemIdsRef.current.has(entry.item)) continue;
      detailedItemIdsRef.current.add(entry.item);
      void fetchItem(entry.item)
        .then((full) => {
          if (cancelled) return;
          setItemById((prev) => {
            const next = new Map(prev);
            next.set(full.id, { ...prev.get(full.id), ...full });
            return next;
          });
        })
        .catch(() => {
          // Keep summary item data if detail fetch fails.
        });
    }
    return () => {
      cancelled = true;
    };
  }, [linkedItems, compositeById]);

  const handleAddSubgroup = React.useCallback(async () => {
    const trimmed = subgroupName.trim();
    if (!trimmed || addingSubgroup) return;
    setAddingSubgroup(true);
    try {
      await createGroup({ name: trimmed, parent: detail.id, items: [] });
      setSubgroupName("");
      setSubgroupDraftOpen(false);
      toastSuccess(t("modal.createdToast"));
      onSaved?.();
    } catch (error) {
      toastApiError(error, t("modal.createError"));
    } finally {
      setAddingSubgroup(false);
    }
  }, [addingSubgroup, detail.id, onSaved, subgroupName, t]);

  const formatSubgroupCreatedAt = React.useCallback(
    (iso?: string | null) => {
      if (!iso) return "—";
      const d = new Date(iso);
      return Number.isNaN(d.getTime()) ? "—" : dateFmt.format(d);
    },
    [dateFmt],
  );

  const formatSubgroupCreatedBy = React.useCallback(
    (user?: GroupSubgroup["created_by"]) => {
      if (!user) return "—";
      if (typeof user === "string") return user.trim() || "—";
      return user.username?.trim() || user.email?.trim() || "—";
    },
    [],
  );

  const linkedItemIds = React.useMemo(
    () => new Set(linkedItems.map((entry) => entry.item)),
    [linkedItems],
  );

  const handlePickPart = React.useCallback(
    async (pick: ItemSourcePick, customAbbreviation?: string) => {
      if (addingPart || linkedItemIds.has(pick.itemId)) return;
      const custom = normalizeGroupAbbreviation(customAbbreviation ?? "");
      const words = pick.name.trim().split(/\s+/).filter(Boolean);
      const rawAbbr =
        words.length >= 2
          ? words.map((w) => w[0] ?? "").join("")
          : pick.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3);
      const abbreviation = custom || normalizeGroupAbbreviation(rawAbbr) || "IT";

      setAddingPart(true);
      try {
        const merged: GroupItemRef[] = [
          ...linkedItems.map((entry) => ({
            item: entry.item,
            abbreviation: entry.abbreviation,
          })),
          { item: pick.itemId, abbreviation },
        ];
        await updateGroup(detail.id, { items: merged });
        toastSuccess(t("modal.updatedToast"));
        onSaved?.();
      } catch (error) {
        toastApiError(error, t("modal.compositeLoadError"));
      } finally {
        setAddingPart(false);
      }
    },
    [addingPart, detail.id, linkedItemIds, linkedItems, onSaved, t],
  );

  const handleRemovePart = React.useCallback(
    async (itemId: number) => {
      if (addingPart) return;
      setAddingPart(true);
      try {
        const remaining: GroupItemRef[] = linkedItems
          .filter((entry) => entry.item !== itemId)
          .map((entry) => ({
            item: entry.item,
            abbreviation: entry.abbreviation,
          }));
        await updateGroup(detail.id, { items: remaining });
        toastSuccess(t("modal.updatedToast"));
        onSaved?.();
      } catch (error) {
        toastApiError(error, t("modal.compositeLoadError"));
      } finally {
        setAddingPart(false);
      }
    },
    [addingPart, detail.id, linkedItems, onSaved, t],
  );

  const handleUpdateAbbreviation = React.useCallback(
    async (itemId: number, abbreviation: string) => {
      const items: GroupItemRef[] = linkedItems.map((entry) => ({
        item: entry.item,
        abbreviation: entry.item === itemId ? abbreviation : entry.abbreviation,
      }));
      try {
        await updateGroup(detail.id, { items });
        toastSuccess(t("modal.updatedToast"));
        onSaved?.();
      } catch (error) {
        toastApiError(error, t("modal.compositeLoadError"));
        throw error;
      }
    },
    [detail.id, linkedItems, onSaved, t],
  );

  const partsLinkedItems = React.useMemo(
    () => linkedItems.filter((entry) => itemById.get(entry.item)?.item_type !== "service"),
    [linkedItems, itemById],
  );

  const labourLinkedItems = React.useMemo(
    () => linkedItems.filter((entry) => itemById.get(entry.item)?.item_type === "service"),
    [linkedItems, itemById],
  );

  const compositeSelectOptions = React.useMemo(() => {
    const compOpts = Array.from(compositeById.values())
      .filter((it) => !linkedItemIds.has(it.id))
      .map((it) => ({ value: String(it.id), label: it.name }));
    const goodsOpts = Array.from(itemById.values())
      .filter((it) => it.item_type !== "service" && !compositeById.has(it.id) && !linkedItemIds.has(it.id))
      .map((it) => ({ value: String(it.id), label: it.name }));
    return [...compOpts, ...goodsOpts];
  }, [compositeById, itemById, linkedItemIds]);

  const labourSelectOptions = React.useMemo(
    () =>
      Array.from(itemById.values())
        .filter((it) => it.item_type === "service" && !linkedItemIds.has(it.id))
        .map((it) => ({ value: String(it.id), label: it.name })),
    [itemById, linkedItemIds],
  );

  const addItemSearch = (
    <ItemSourceSearch
      sources={partTab === "labour" ? ["item"] : ["prebuild", "item"]}
      itemType={partTab === "labour" ? "service" : "goods"}
      placeholder={partTab === "labour" ? "Search labour" : "Search item or prebuild"}
      excludeIds={linkedItemIds}
      disabled={addingPart}
      onPick={(pick) => void handlePickPart(pick)}
      className="w-64 sm:w-72"
    />
  );

  return (
    <DetailPagePadding>
      <div className={detailPageStackClassName}>
        {embedded ? null : (
        <DetailPanelCard title={t("detail.sectionOverview")}>
          <DetailMetricsGrid>
            <DetailEditableField
              label={t("table.name")}
              value={detail.name}
              kind="text"
              required
              requiredMessage={t("modal.nameError")}
              editAriaLabel={tActions("edit")}
              onSave={(next) => patchField({ name: next.trim() })}
            >
              <span className="break-words">{detail.name}</span>
            </DetailEditableField>
            <DetailEditableField
              label="Description"
              value={detail.description ?? ""}
              kind="text"
              editAriaLabel={tActions("edit")}
              onSave={(next) => patchField({ description: next.trim() })}
            >
              {detail.description?.trim() ? (
                <span className="whitespace-pre-wrap break-words">{detail.description}</span>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </DetailEditableField>
          </DetailMetricsGrid>
        </DetailPanelCard>
        )}

        <DetailRelatedSection
          id="subgroups"
          title={t("detail.sectionSubgroups")}
          icon={FolderTree}
          count={subgroups.length}
        >
          <LineItemsCard>
            <LineItemsTable
              minWidth="min-w-[34rem]"
              columns={[
                { id: "name", header: "Name" },
                { id: "created_at", header: tMeta("createdAt"), width: "w-[12rem]" },
                { id: "created_by", header: tMeta("createdBy"), width: "w-[12rem]" },
              ]}
            >
              {subgroups.map((subgroup) => (
                <LineItemsRow key={subgroup.id}>
                  <LineItemsCell>
                    <button
                      type="button"
                      onClick={() => {
                        pushGroupNavTrail({ id: subgroup.id, name: subgroup.name });
                        if (onOpenSubgroup) {
                          onOpenSubgroup(subgroup.id, subgroup.name);
                          return;
                        }
                        router.push(`${routes.dashboard.groups}/${subgroup.id}`);
                      }}
                      className={cn(
                        "block w-full truncate text-left text-sm font-medium",
                        entityNameLinkClassName,
                      )}
                    >
                      {subgroup.name}
                    </button>
                  </LineItemsCell>
                  <LineItemsCell className="tabular-nums text-slate-600 dark:text-slate-400">
                    {formatSubgroupCreatedAt(subgroup.created_at)}
                  </LineItemsCell>
                  <LineItemsCell className="truncate text-slate-600 dark:text-slate-400">
                    {formatSubgroupCreatedBy(subgroup.created_by)}
                  </LineItemsCell>
                  <LineItemsCell className="w-8" />
                </LineItemsRow>
              ))}
              {subgroupDraftOpen ? (
                <LineItemsRow key="draft-subgroup">
                  <LineItemsCell>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void handleAddSubgroup();
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={subgroupName}
                        onChange={(e) => setSubgroupName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") {
                            setSubgroupName("");
                            setSubgroupDraftOpen(false);
                          }
                        }}
                        placeholder="Enter subgroup name"
                        disabled={addingSubgroup}
                        className={cn(surfaceInputClassName, "w-full")}
                      />
                      <AppButton
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={addingSubgroup || !subgroupName.trim()}
                        loading={addingSubgroup}
                      >
                        {tActions("save")}
                      </AppButton>
                    </form>
                  </LineItemsCell>
                  <LineItemsCell className="text-slate-400">—</LineItemsCell>
                  <LineItemsCell className="text-slate-400">—</LineItemsCell>
                  <LineItemsRemoveCell
                    label={tActions("cancel")}
                    disabled={addingSubgroup}
                    onRemove={() => {
                      setSubgroupName("");
                      setSubgroupDraftOpen(false);
                    }}
                  />
                </LineItemsRow>
              ) : null}
              {subgroups.length === 0 && !subgroupDraftOpen ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-6 text-center text-sm text-slate-400 dark:text-slate-500"
                  >
                    {t("detail.subgroupsEmptyTitle")}
                  </td>
                </tr>
              ) : null}
            </LineItemsTable>
            <LineItemsAddBar>
              <LineItemsAddButton
                disabled={addingSubgroup || subgroupDraftOpen}
                onClick={() => setSubgroupDraftOpen(true)}
              >
                {t("detail.addSubgroup")}
              </LineItemsAddButton>
            </LineItemsAddBar>
          </LineItemsCard>
        </DetailRelatedSection>

        {!embedded ? (
          <DetailRelatedSection
            id="parts"
            title="Parts & Labour"
            icon={Package}
            count={linkedItems.length}
            actions={addItemSearch}
          >
            <LineItemsCard>
              <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50/60 px-4 pt-2 dark:border-slate-800 dark:bg-slate-900/40">
                {(
                  [
                    { id: "parts", label: t("detail.sectionItems"), count: partsLinkedItems.length },
                    { id: "labour", label: "Labour", count: labourLinkedItems.length },
                  ] as const
                ).map((tab) => {
                  const active = partTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPartTab(tab.id)}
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
              {partTab === "parts" ? (
                <>
                  <LineItemsTable
                    minWidth="min-w-[44rem]"
                    columns={[
                      { id: "item", header: "Name" },
                      { id: "cost", header: "Cost price", width: "w-[7.5rem]", align: "center" },
                      { id: "sell", header: "Sell price", width: "w-[7.5rem]", align: "center" },
                      { id: "markup", header: "Markup", width: "w-[6.5rem]", align: "center" },
                      { id: "abbr", header: "Abbreviation", width: "w-[9rem]" },
                    ]}
                  >
                    {partsLinkedItems.map((entry, index) => {
                      const composite = compositeById.get(entry.item);
                      const regularItem = itemById.get(entry.item);
                      const itemName = entry.item_name ?? composite?.name ?? regularItem?.name ?? "—";
                      const rawCost = composite?.cost_price ?? regularItem?.cost_price;
                      const costVal = rawCost != null ? Number(rawCost) : null;
                      const sellPrice =
                        entry.item_selling_price ??
                        entry.selling_price ??
                        composite?.selling_price ??
                        regularItem?.selling_price;
                      const sellVal = sellPrice != null ? Number(sellPrice) : null;
                      const markupVal =
                        costVal != null && sellVal != null && costVal > 0
                          ? ((sellVal - costVal) / costVal) * 100
                          : null;
                      const detailHref = composite
                        ? `${routes.dashboard.compositeItems}/${entry.item}`
                        : `${routes.dashboard.items}/${entry.item}`;
                      return (
                        <LineItemsRow key={`${entry.id ?? index}-${entry.item}`}>
                          <LineItemsCell>
                            <DetailEntityLink
                              href={detailHref}
                              className="block truncate text-sm font-medium text-blue-600 underline-offset-2 hover:underline"
                            >
                              {itemName}
                            </DetailEntityLink>
                          </LineItemsCell>
                          <LineItemsCell align="center" className="tabular-nums text-slate-700 dark:text-slate-200">
                            {costVal != null && Number.isFinite(costVal) ? moneyDisplay(costVal) : "—"}
                          </LineItemsCell>
                          <LineItemsCell align="center" className="tabular-nums text-slate-700 dark:text-slate-200">
                            {sellVal != null && Number.isFinite(sellVal) ? moneyDisplay(sellVal) : "—"}
                          </LineItemsCell>
                          <LineItemsCell align="center" className="tabular-nums text-slate-700 dark:text-slate-200">
                            {markupVal != null && Number.isFinite(markupVal) ? `${markupVal.toFixed(1)}%` : "—"}
                          </LineItemsCell>
                          <LineItemsCell>
                            <InlineEditCell
                              value={entry.abbreviation?.trim() ?? ""}
                              disabled={addingPart}
                              editLabel={tActions("edit")}
                              maxLength={GROUP_ABBREVIATION_MAX_LENGTH}
                              normalize={normalizeGroupAbbreviation}
                              inputClassName="uppercase"
                              onSave={(next) => handleUpdateAbbreviation(entry.item, next)}
                            />
                          </LineItemsCell>
                          <LineItemsRemoveCell
                            label={t("modal.removeCompositeItem")}
                            disabled={addingPart}
                            onRemove={() => void handleRemovePart(entry.item)}
                          />
                        </LineItemsRow>
                      );
                    })}
                    {(partsLinkedItems.length === 0 && draftPartIds.length === 0
                      ? ["initial-draft"]
                      : draftPartIds
                    ).map((draftId) => {
                      const draft = draftEntries[draftId] ?? { itemId: "", abbreviation: "" };
                      const idNum = Number(draft.itemId);
                      const compOpt = Number.isFinite(idNum) && idNum > 0 ? compositeById.get(idNum) : undefined;
                      const itemOpt = Number.isFinite(idNum) && idNum > 0 ? itemById.get(idNum) : undefined;
                      const costN = Number(compOpt?.cost_price ?? itemOpt?.cost_price);
                      const sellN = Number(compOpt?.selling_price ?? itemOpt?.selling_price);
                      const hasCost = Number.isFinite(costN) && (compOpt?.cost_price != null || itemOpt?.cost_price != null);
                      const hasSell = Number.isFinite(sellN) && (compOpt?.selling_price != null || itemOpt?.selling_price != null);
                      const markupPct = hasCost && hasSell && costN > 0 ? Math.round(((sellN - costN) / costN) * 100) : null;
                      const canSave = Number.isFinite(idNum) && idNum > 0 && draft.abbreviation.trim().length > 0;
                      const commitPart = () => {
                        if (!canSave) return;
                        setDraftPartIds((prev) => prev.filter((id) => id !== draftId));
                        setDraftEntries((prev) => {
                          const { [draftId]: _, ...rest } = prev;
                          return rest;
                        });
                        void handlePickPart(
                          {
                            itemId: idNum,
                            name: compOpt?.name ?? itemOpt?.name ?? `#${idNum}`,
                            item: itemOpt ?? null,
                            source: compOpt ? "prebuild" : "item",
                          },
                          draft.abbreviation,
                        );
                      };
                      return (
                      <LineItemsRow key={draftId}>
                        <LineItemsCell>
                          <CheckmarkSelect
                            listLabel="Name"
                            value={draft.itemId}
                            emptyLabel="Select item"
                            disabled={addingPart}
                            options={compositeSelectOptions}
                            portaled
                            searchable
                            onAdd={() => router.push(`${routes.dashboard.items}/create`)}
                            addLabel="Add new item"
                            addAriaLabel="Add new item"
                            onChange={(nextVal) => {
                              setDraftEntries((prev) => ({
                                ...prev,
                                [draftId]: { itemId: nextVal, abbreviation: prev[draftId]?.abbreviation ?? "" },
                              }));
                            }}
                          />
                        </LineItemsCell>
                        <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-400">
                          {hasCost ? moneyDisplay(costN) : "—"}
                        </LineItemsCell>
                        <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-400">
                          {hasSell ? moneyDisplay(sellN) : "—"}
                        </LineItemsCell>
                        <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-400">
                          {markupPct != null ? `${markupPct}%` : "—"}
                        </LineItemsCell>
                        <LineItemsCell>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={draft.abbreviation}
                              maxLength={GROUP_ABBREVIATION_MAX_LENGTH}
                              disabled={addingPart || !draft.itemId}
                              placeholder="e.g. HM"
                              onChange={(e) => {
                                const val = normalizeGroupAbbreviation(e.target.value);
                                setDraftEntries((prev) => ({
                                  ...prev,
                                  [draftId]: { itemId: prev[draftId]?.itemId ?? "", abbreviation: val },
                                }));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitPart();
                                }
                              }}
                              className={cn(surfaceInputClassName, "h-8 w-full text-sm")}
                            />
                            {draft.itemId ? (
                              <AppButton
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={addingPart || !canSave}
                                onClick={commitPart}
                                className="!h-8 shrink-0 !px-2.5 text-xs"
                              >
                                {tActions("save")}
                              </AppButton>
                            ) : null}
                          </div>
                        </LineItemsCell>
                        <LineItemsRemoveCell
                          label={t("modal.removeCompositeItem")}
                          disabled={addingPart || (partsLinkedItems.length === 0 && draftPartIds.length <= 1)}
                          onRemove={() => {
                            setDraftPartIds((prev) => prev.filter((id) => id !== draftId));
                            setDraftEntries((prev) => {
                              const { [draftId]: _, ...rest } = prev;
                              return rest;
                            });
                          }}
                        />
                      </LineItemsRow>
                      );
                    })}
                  </LineItemsTable>
                  <LineItemsAddBar>
                    <LineItemsAddButton
                      disabled={addingPart}
                      onClick={() =>
                        setDraftPartIds((prev) => [...prev, `draft-${draftSeqRef.current++}`])
                      }
                    >
                      Add part
                    </LineItemsAddButton>
                  </LineItemsAddBar>
                </>
              ) : (
                <>
                  <LineItemsTable
                    minWidth="min-w-[68rem]"
                    columns={[
                      { id: "item", header: "Name", width: "w-[14rem]" },
                      { id: "basePay", header: "Base Pay/hr", width: "w-[7.5rem]", align: "right" },
                      { id: "benefit", header: "Benefit/hr", width: "w-[6.5rem]", align: "right" },
                      { id: "margin", header: "Margin/hr", width: "w-[6.5rem]", align: "right" },
                      { id: "other", header: "Other/hr", width: "w-[6.5rem]", align: "right" },
                      { id: "clientCharge", header: "Client Charge/hr", width: "w-[8.5rem]", align: "right" },
                      { id: "hours", header: "Install Hrs", width: "w-[6.5rem]", align: "center" },
                      { id: "abbr", header: "Abbreviation", width: "w-[9rem]" },
                    ]}
                  >
                    {labourLinkedItems.map((entry, index) => {
                      const labourItem = itemById.get(entry.item);
                      const itemName = entry.item_name ?? labourItem?.name ?? "—";
                      return (
                        <LineItemsRow key={`${entry.id ?? index}-${entry.item}`}>
                          <LineItemsCell>
                            <DetailEntityLink
                              href={`${routes.dashboard.items}/${entry.item}`}
                              className="block truncate text-sm font-medium text-blue-600 underline-offset-2 hover:underline"
                            >
                              {itemName}
                            </DetailEntityLink>
                          </LineItemsCell>
                          <CompositeLabourPriceCells item={labourItem} />
                          <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-400">
                            {labourItem && parseItemNumber(labourItem.installation_hours) > 0
                              ? parseItemNumber(labourItem.installation_hours)
                              : "—"}
                          </LineItemsCell>
                          <LineItemsCell>
                            <InlineEditCell
                              value={entry.abbreviation?.trim() ?? ""}
                              disabled={addingPart}
                              editLabel={tActions("edit")}
                              maxLength={GROUP_ABBREVIATION_MAX_LENGTH}
                              normalize={normalizeGroupAbbreviation}
                              inputClassName="uppercase"
                              onSave={(next) => handleUpdateAbbreviation(entry.item, next)}
                            />
                          </LineItemsCell>
                          <LineItemsRemoveCell
                            label={t("modal.removeCompositeItem")}
                            disabled={addingPart}
                            onRemove={() => void handleRemovePart(entry.item)}
                          />
                        </LineItemsRow>
                      );
                    })}
                    {(labourLinkedItems.length === 0 && draftLabourIds.length === 0
                      ? ["initial-labour-draft"]
                      : draftLabourIds
                    ).map((draftId) => {
                      const draft = draftEntries[draftId] ?? { itemId: "", abbreviation: "" };
                      const idNum = Number(draft.itemId);
                      const opt = Number.isFinite(idNum) && idNum > 0 ? itemById.get(idNum) : undefined;
                      const hrs = opt ? parseItemNumber(opt.installation_hours) : null;
                      const canSave = Number.isFinite(idNum) && idNum > 0 && draft.abbreviation.trim().length > 0;
                      const commitLabour = () => {
                        if (!canSave) return;
                        setDraftLabourIds((prev) => prev.filter((id) => id !== draftId));
                        setDraftEntries((prev) => {
                          const { [draftId]: _, ...rest } = prev;
                          return rest;
                        });
                        void handlePickPart(
                          {
                            itemId: idNum,
                            name: opt?.name ?? `#${idNum}`,
                            item: opt ?? null,
                            source: "item",
                          },
                          draft.abbreviation,
                        );
                      };
                      return (
                      <LineItemsRow key={draftId}>
                        <LineItemsCell>
                          <CheckmarkSelect
                            listLabel="Labour"
                            value={draft.itemId}
                            emptyLabel="Select labour"
                            disabled={addingPart}
                            options={labourSelectOptions}
                            portaled
                            searchable
                            onAdd={() => router.push(`${routes.dashboard.items}/create?item_type=service`)}
                            addLabel="Add new labour"
                            addAriaLabel="Add new labour"
                            onChange={(nextVal) => {
                              setDraftEntries((prev) => ({
                                ...prev,
                                [draftId]: { itemId: nextVal, abbreviation: prev[draftId]?.abbreviation ?? "" },
                              }));
                            }}
                          />
                        </LineItemsCell>
                        <CompositeLabourPriceCells item={opt ?? null} />
                        <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-400">
                          {hrs != null ? hrs : "—"}
                        </LineItemsCell>
                        <LineItemsCell>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={draft.abbreviation}
                              maxLength={GROUP_ABBREVIATION_MAX_LENGTH}
                              disabled={addingPart || !draft.itemId}
                              placeholder="e.g. LA"
                              onChange={(e) => {
                                const val = normalizeGroupAbbreviation(e.target.value);
                                setDraftEntries((prev) => ({
                                  ...prev,
                                  [draftId]: { itemId: prev[draftId]?.itemId ?? "", abbreviation: val },
                                }));
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitLabour();
                                }
                              }}
                              className={cn(surfaceInputClassName, "h-8 w-full text-sm")}
                            />
                            {draft.itemId ? (
                              <AppButton
                                type="button"
                                variant="primary"
                                size="sm"
                                disabled={addingPart || !canSave}
                                onClick={commitLabour}
                                className="!h-8 shrink-0 !px-2.5 text-xs"
                              >
                                {tActions("save")}
                              </AppButton>
                            ) : null}
                          </div>
                        </LineItemsCell>
                        <LineItemsRemoveCell
                          label={t("modal.removeCompositeItem")}
                          disabled={addingPart || (labourLinkedItems.length === 0 && draftLabourIds.length <= 1)}
                          onRemove={() => {
                            setDraftLabourIds((prev) => prev.filter((id) => id !== draftId));
                            setDraftEntries((prev) => {
                              const { [draftId]: _, ...rest } = prev;
                              return rest;
                            });
                          }}
                        />
                      </LineItemsRow>
                      );
                    })}
                  </LineItemsTable>
                  <LineItemsAddBar>
                    <LineItemsAddButton
                      disabled={addingPart}
                      onClick={() =>
                        setDraftLabourIds((prev) => [...prev, `draft-labour-${draftSeqRef.current++}`])
                      }
                    >
                      Add labour
                    </LineItemsAddButton>
                  </LineItemsAddBar>
                </>
              )}
            </LineItemsCard>
          </DetailRelatedSection>
        ) : (
        <DetailPanelCard
          title={t("detail.sectionItems")}
          headerRight={
            embedded && onAddManyLinkedItems && selectedLinkedIds.size > 0 ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {tDraft("partsLabourSelectedCount", { count: selectedLinkedIds.size })}
                </span>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const payloads: GroupLinkedItemAddPayload[] = [];
                    for (const entry of linkedItems) {
                      if (!selectedLinkedIds.has(entry.item)) continue;
                      const composite = compositeById.get(entry.item);
                      const itemName = entry.item_name ?? composite?.name ?? `#${entry.item}`;
                      const sellPrice =
                        entry.item_selling_price ?? entry.selling_price ?? composite?.selling_price;
                      const sellNum =
                        typeof sellPrice === "number"
                          ? sellPrice
                          : Number.parseFloat(String(sellPrice ?? "")) || 0;
                      const pricing = quotationDraftLineCatalogPricing(composite, sellNum);
                      payloads.push({
                        itemId: entry.item,
                        name: itemName === "—" ? `#${entry.item}` : itemName,
                        unitPrice: pricing.sellingPrice,
                        costPrice: pricing.costPrice,
                        markupPercentage: pricing.markupPercentage,
                        defaultMarkup: pricing.defaultMarkup,
                        installationHours: pricing.installationHours,
                        isComposite: Boolean(composite?.is_composite),
                        groupId: detail.id,
                        groupName: detail.name?.trim() || `#${detail.id}`,
                      });
                    }
                    if (payloads.length > 0) {
                      onAddManyLinkedItems(payloads);
                      setSelectedLinkedIds(new Set());
                    }
                  }}
                >
                  {tDraft("partsLabourAddSelected")}
                </AppButton>
                <AppButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedLinkedIds(new Set())}
                >
                  {tDraft("partsLabourClearSelection")}
                </AppButton>
              </div>
            ) : (
              addItemSearch
            )
          }
        >
          {linkedItems.length > 0 ? (
            <DetailLinkedTable
                rowNumberHeader={t("detail.colNo")}
                columns={[
                  ...(embedded && onAddManyLinkedItems
                    ? [
                        {
                          id: "select",
                          header: (
                            <input
                              type="checkbox"
                              aria-label={tDraft("partsLabourAddSelected")}
                              checked={
                                linkedItems.length > 0 &&
                                linkedItems.every((e) => selectedLinkedIds.has(e.item))
                              }
                              onChange={() => {
                                setSelectedLinkedIds((prev) => {
                                  if (linkedItems.every((e) => prev.has(e.item))) return new Set();
                                  return new Set(linkedItems.map((e) => e.item));
                                });
                              }}
                              className="size-4 cursor-pointer rounded border-slate-300 accent-blue-600"
                            />
                          ),
                          narrow: true as const,
                          align: "center" as const,
                          widthClass: "w-10",
                        },
                      ]
                    : []),
                  { id: "item", header: t("detail.colItem"), widthClass: "min-w-0 w-auto" },
                  {
                    id: "components",
                    header: t("detail.colComponentCount"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-28",
                  },
                  {
                    id: "qty",
                    header: t("detail.colQuantity"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-20",
                  },
                  {
                    id: "cost",
                    header: t("detail.colCost"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-28",
                  },
                  {
                    id: "sell",
                    header: t("detail.colSell"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-28",
                  },
                  ...(onAddLinkedItem
                    ? [
                        {
                          id: "actions",
                          header: "",
                          narrow: true as const,
                          align: "right" as const,
                          widthClass: "w-20",
                        },
                      ]
                    : []),
                ]}
              >
                {linkedItems.map((entry, index) => {
                  const composite = compositeById.get(entry.item);
                  const itemName = entry.item_name ?? composite?.name ?? "—";
                  const componentCount =
                    entry.components?.length ?? composite?.components?.length ?? null;
                  const sellPrice =
                    entry.item_selling_price ?? entry.selling_price ?? composite?.selling_price;
                  const sellNum =
                    typeof sellPrice === "number"
                      ? sellPrice
                      : Number.parseFloat(String(sellPrice ?? "")) || 0;
                  return (
                    <DetailLinkedTableRow
                      key={`${entry.id ?? index}-${entry.item}`}
                      index={index}
                      className="group"
                    >
                      {embedded && onAddManyLinkedItems ? (
                        <DetailLinkedTableTd
                          narrow
                          className={detailLinkedTableCellClassName({
                            align: "center",
                            narrow: true,
                          })}
                        >
                          <input
                            type="checkbox"
                            aria-label={itemName}
                            checked={selectedLinkedIds.has(entry.item)}
                            onChange={() => {
                              setSelectedLinkedIds((prev) => {
                                const next = new Set(prev);
                                if (next.has(entry.item)) next.delete(entry.item);
                                else next.add(entry.item);
                                return next;
                              });
                            }}
                            className="size-4 cursor-pointer rounded border-slate-300 accent-blue-600"
                          />
                        </DetailLinkedTableTd>
                      ) : null}
                      <DetailLinkedTableTd
                        className={detailLinkedTableCellClassName({
                          align: "left",
                          cellClassName: "font-medium text-slate-900 dark:text-slate-100",
                        })}
                      >
                        {embedded ? (
                          <span className="block truncate">
                            {formatLinkedItemLabel(itemName, entry.abbreviation)}
                          </span>
                        ) : (
                          <DetailEntityLink
                            href={`${routes.dashboard.compositeItems}/${entry.item}`}
                            className="block truncate text-blue-600 underline-offset-2 hover:underline"
                          >
                            {formatLinkedItemLabel(itemName, entry.abbreviation)}
                          </DetailEntityLink>
                        )}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({
                          align: "right",
                          narrow: true,
                          cellClassName: "tabular-nums",
                        })}
                      >
                        {componentCount != null ? componentCount : "—"}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({
                          align: "right",
                          narrow: true,
                          cellClassName: "tabular-nums",
                        })}
                      >
                        {composite?.quantity ?? "—"}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({
                          align: "right",
                          narrow: true,
                          cellClassName: "tabular-nums",
                        })}
                      >
                        {moneyDisplay(composite?.cost_price)}
                      </DetailLinkedTableTd>
                      <DetailLinkedTableTd
                        narrow
                        className={detailLinkedTableCellClassName({
                          align: "right",
                          narrow: true,
                          cellClassName: "tabular-nums",
                        })}
                      >
                        {moneyDisplay(sellPrice)}
                      </DetailLinkedTableTd>
                      {onAddLinkedItem ? (
                        <DetailLinkedTableTd
                          narrow
                          className={detailLinkedTableCellClassName({
                            align: "right",
                            narrow: true,
                          })}
                        >
                          <AppButton
                            type="button"
                            variant="primary"
                            size="sm"
                            className="!h-7 !px-2.5 text-xs whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                            onClick={() => {
                              const pricing = quotationDraftLineCatalogPricing(composite, sellNum);
                              onAddLinkedItem({
                                itemId: entry.item,
                                name: itemName === "—" ? `#${entry.item}` : itemName,
                                unitPrice: pricing.sellingPrice,
                                costPrice: pricing.costPrice,
                                markupPercentage: pricing.markupPercentage,
                                defaultMarkup: pricing.defaultMarkup,
                                installationHours: pricing.installationHours,
                                isComposite: Boolean(composite?.is_composite),
                                groupId: detail.id,
                                groupName: detail.name?.trim() || `#${detail.id}`,
                              });
                            }}
                          >
                            {tDraft("partsLabourAddSelected")}
                          </AppButton>
                        </DetailLinkedTableTd>
                      ) : null}
                    </DetailLinkedTableRow>
                  );
                })}
              </DetailLinkedTable>
          ) : (
            <LineItemsCard>
              <LineItemsTable
                minWidth="min-w-[44rem]"
                columns={[
                  { id: "item", header: "Name" },
                  { id: "cost", header: "Cost price", width: "w-[7.5rem]", align: "center" },
                  { id: "sell", header: "Sell price", width: "w-[7.5rem]", align: "center" },
                  { id: "markup", header: "Markup", width: "w-[6.5rem]", align: "center" },
                  { id: "abbr", header: "Abbreviation", width: "w-[9rem]" },
                ]}
              >
                {(draftPartIds.length === 0 ? ["initial-draft"] : draftPartIds).map((draftId) => (
                  <LineItemsRow key={draftId}>
                    <LineItemsCell>
                      <CheckmarkSelect
                        listLabel="Name"
                        value=""
                        emptyLabel="Select item"
                        disabled={addingPart}
                        options={compositeSelectOptions}
                        onChange={(nextVal) => {
                          const idNum = Number(nextVal);
                          if (!Number.isFinite(idNum) || idNum <= 0) return;
                          const opt = compositeById.get(idNum);
                          setDraftPartIds((prev) => prev.filter((id) => id !== draftId));
                          void handlePickPart({
                            itemId: idNum,
                            name: opt?.name ?? `#${idNum}`,
                            item: null,
                            source: "prebuild",
                          });
                        }}
                      />
                    </LineItemsCell>
                    <LineItemsCell align="center" className="tabular-nums text-slate-400">
                      —
                    </LineItemsCell>
                    <LineItemsCell align="center" className="tabular-nums text-slate-400">
                      —
                    </LineItemsCell>
                    <LineItemsCell align="center" className="tabular-nums text-slate-400">
                      —
                    </LineItemsCell>
                    <LineItemsCell>
                      <input
                        type="text"
                        disabled
                        placeholder="e.g. HM"
                        className={cn(surfaceInputClassName, "w-full")}
                      />
                    </LineItemsCell>
                    <LineItemsRemoveCell
                      label={t("modal.removeCompositeItem")}
                      disabled={addingPart || draftPartIds.length <= 1}
                      onRemove={() =>
                        setDraftPartIds((prev) => prev.filter((id) => id !== draftId))
                      }
                    />
                  </LineItemsRow>
                ))}
              </LineItemsTable>
              <LineItemsAddBar>
                <LineItemsAddButton
                  disabled={addingPart}
                  onClick={() =>
                    setDraftPartIds((prev) => [...prev, `draft-${draftSeqRef.current++}`])
                  }
                >
                  Add part
                </LineItemsAddButton>
              </LineItemsAddBar>
            </LineItemsCard>
          )}
        </DetailPanelCard>
        )}

        {embedded ? null : (
        <DetailSystemMetadataSection
          createdAt={detail.created_at}
          modifiedAt={detail.modified_at}
          dateFmt={dateFmt}
          createdBy={detail.created_by}
          modifiedBy={detail.modified_by}
          labels={{
            sectionTitle: tMeta("systemMetadata"),
            createdAt: t("fields.createdAt"),
            updatedAt: t("fields.updatedAt"),
            createdBy: t("detail.createdBy"),
            modifiedBy: tMeta("modifiedBy"),
            notModifiedYet: tMeta("notModifiedYet"),
          }}
        />
        )}
      </div>

      <GroupAddSubgroupModal
        open={addSubgroupOpen}
        parentId={detail.id}
        onClose={() => setAddSubgroupOpen(false)}
        onSaved={(createdId, createdName) => {
          onSaved?.();
          pushGroupNavTrail({ id: createdId, name: createdName });
          if (onOpenSubgroup) {
            onOpenSubgroup(createdId, createdName);
            return;
          }
          router.push(`${routes.dashboard.groups}/${createdId}`);
        }}
      />
    </DetailPagePadding>
  );
}
