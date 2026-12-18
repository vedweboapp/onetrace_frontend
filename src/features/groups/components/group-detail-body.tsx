"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DetailEntityLink,
  DetailSystemMetadataSection,
  entityNameLinkClassName,
} from "@/shared/components/entity";
import { fetchCompositeItemsPage } from "@/features/composite-items/api/composite-item.api";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { updateGroup } from "@/features/groups/api/group.api";
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";
import { ItemSourceSearch, type ItemSourcePick } from "@/features/items/components/item-source-search";
import { GroupAddSubgroupModal } from "@/features/groups/components/group-add-subgroup-modal";
import type { Group, GroupItemRef } from "@/features/groups/types/group.types";
import { normalizeGroupAbbreviation } from "@/features/groups/utils/group-composite-rows.util";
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
import { AppButton, DashboardEmptyState } from "@/shared/ui";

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
  const [addSubgroupOpen, setAddSubgroupOpen] = React.useState(false);
  const [addingPart, setAddingPart] = React.useState(false);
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
    if (linkedItems.length === 0) {
      setCompositeById(new Map());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchCompositeItemsPage(1, 20, { dropdown: true });
        if (cancelled) return;
        setCompositeById(new Map(items.map((it) => [it.id, it])));
      } catch {
        if (!cancelled) setCompositeById(new Map());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detail.id, linkedItems.length]);

  const addSubgroupButton = (
    <AppButton
      type="button"
      variant="secondary"
      size="sm"
      className="gap-1.5"
      onClick={() => setAddSubgroupOpen(true)}
    >
      <Plus className="size-3.5" aria-hidden />
      {t("detail.addSubgroup")}
    </AppButton>
  );

  const linkedItemIds = React.useMemo(
    () => new Set(linkedItems.map((entry) => entry.item)),
    [linkedItems],
  );

  const handlePickPart = React.useCallback(
    async (pick: ItemSourcePick) => {
      if (addingPart || linkedItemIds.has(pick.itemId)) return;
      const words = pick.name.trim().split(/\s+/).filter(Boolean);
      const rawAbbr =
        words.length >= 2
          ? words.map((w) => w[0] ?? "").join("")
          : pick.name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 3);
      const abbreviation = normalizeGroupAbbreviation(rawAbbr) || "IT";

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

  const addItemSearch = (
    <ItemSourceSearch
      sources={["prebuild", "item"]}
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
            <DetailMetricCard label={t("table.itemCount")}>
              <span className="tabular-nums">{linkedItems.length}</span>
            </DetailMetricCard>
            <DetailMetricCard label={t("detail.subgroupCount")}>
              <span className="tabular-nums">{subgroups.length}</span>
            </DetailMetricCard>
          </DetailMetricsGrid>
        </DetailPanelCard>
        )}

        <DetailPanelCard title={t("detail.sectionSubgroups")} headerRight={addSubgroupButton}>
          {subgroups.length > 0 ? (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {subgroups.map((subgroup) => (
                <li key={subgroup.id}>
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
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-900/40 sm:px-4"
                  >
                    <span
                      className={cn(
                        "min-w-0 flex-1 truncate text-sm font-semibold",
                        entityNameLinkClassName,
                      )}
                    >
                      {subgroup.name}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <DashboardEmptyState
              compact
              iconName="groups"
              title={t("detail.subgroupsEmptyTitle")}
              description={t("detail.subgroupsEmptyDescription")}
            />
          )}
        </DetailPanelCard>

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
                          widthClass: "w-12",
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
                            className="whitespace-nowrap opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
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
            <DashboardEmptyState
              compact
              iconName="compositeItems"
              title={t("detail.itemsEmptyTitle")}
              description={t("detail.itemsEmptyDescription")}
            />
          )}
        </DetailPanelCard>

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
