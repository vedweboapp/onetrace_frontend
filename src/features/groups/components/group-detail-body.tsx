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
import { GroupAddItemsModal } from "@/features/groups/components/group-add-items-modal";
import { GroupAddSubgroupModal } from "@/features/groups/components/group-add-subgroup-modal";
import type { Group } from "@/features/groups/types/group.types";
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

export function GroupDetailBody({
  detail,
  dateFmt,
  onSaved,
}: {
  detail: Group;
  dateFmt: Intl.DateTimeFormat;
  /** Refresh detail after a successful quick-edit PATCH. */
  onSaved?: () => void;
}) {
  const t = useTranslations("Dashboard.groups");
  const tMeta = useTranslations("Dashboard.common.detail");
  const tActions = useTranslations("Dashboard.common.actions");
  const router = useRouter();
  const { formatMoneyValue: moneyDisplay } = useOrgCurrency();
  const linkedItems = detail.items ?? [];
  const subgroups = detail.subgroups ?? [];
  const [compositeById, setCompositeById] = React.useState<Map<number, CompositeItem>>(new Map());
  const [addSubgroupOpen, setAddSubgroupOpen] = React.useState(false);
  const [addItemsOpen, setAddItemsOpen] = React.useState(false);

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

  const addItemButton = (
    <AppButton
      type="button"
      variant="secondary"
      size="sm"
      className="gap-1.5"
      onClick={() => setAddItemsOpen(true)}
    >
      <Plus className="size-3.5" aria-hidden />
      {t("detail.addItem")}
    </AppButton>
  );

  return (
    <DetailPagePadding>
      <div className={detailPageStackClassName}>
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

        <DetailPanelCard title={t("detail.sectionSubgroups")} headerRight={addSubgroupButton}>
          {subgroups.length > 0 ? (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {subgroups.map((subgroup) => (
                <li key={subgroup.id}>
                  <button
                    type="button"
                    onClick={() => {
                      pushGroupNavTrail({ id: subgroup.id, name: subgroup.name });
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
              action={addSubgroupButton}
            />
          )}
        </DetailPanelCard>

        <DetailPanelCard title={t("detail.sectionItems")} headerRight={addItemButton}>
          {linkedItems.length > 0 ? (
            <>
              <DetailLinkedTable
                rowNumberHeader={t("detail.colNo")}
                columns={[
                  { id: "item", header: t("detail.colItem"), widthClass: "w-[38%]" },
                  {
                    id: "components",
                    header: t("detail.colComponentCount"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-[14%]",
                  },
                  {
                    id: "qty",
                    header: t("detail.colQuantity"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-[12%]",
                  },
                  {
                    id: "cost",
                    header: t("detail.colCost"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-[18%]",
                  },
                  {
                    id: "sell",
                    header: t("detail.colSell"),
                    narrow: true,
                    align: "right",
                    widthClass: "w-[18%]",
                  },
                ]}
              >
                {linkedItems.map((entry, index) => {
                  const composite = compositeById.get(entry.item);
                  const displayName = entry.item_name ?? composite?.name ?? "—";
                  const componentCount =
                    entry.components?.length ?? composite?.components?.length ?? null;
                  const sellPrice =
                    entry.item_selling_price ?? entry.selling_price ?? composite?.selling_price;
                  return (
                    <DetailLinkedTableRow key={`${entry.id ?? index}-${entry.item}`} index={index}>
                      <DetailLinkedTableTd
                        className={detailLinkedTableCellClassName({
                          align: "left",
                          cellClassName: "font-medium text-slate-900 dark:text-slate-100",
                        })}
                      >
                        <DetailEntityLink
                          href={`${routes.dashboard.compositeItems}/${entry.item}`}
                          className="block truncate text-blue-600 underline-offset-2 hover:underline"
                        >
                          {formatLinkedItemLabel(displayName, entry.abbreviation)}
                        </DetailEntityLink>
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
                    </DetailLinkedTableRow>
                  );
                })}
              </DetailLinkedTable>
              <div className="mt-3">{addItemButton}</div>
            </>
          ) : (
            <DashboardEmptyState
              compact
              iconName="compositeItems"
              title={t("detail.itemsEmptyTitle")}
              description={t("detail.itemsEmptyDescription")}
              action={addItemButton}
            />
          )}
        </DetailPanelCard>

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
      </div>

      <GroupAddSubgroupModal
        open={addSubgroupOpen}
        parentId={detail.id}
        onClose={() => setAddSubgroupOpen(false)}
        onSaved={(createdId, createdName) => {
          onSaved?.();
          pushGroupNavTrail({ id: createdId, name: createdName });
          router.push(`${routes.dashboard.groups}/${createdId}`);
        }}
      />
      <GroupAddItemsModal
        open={addItemsOpen}
        groupId={detail.id}
        existingItems={linkedItems}
        onClose={() => setAddItemsOpen(false)}
        onSaved={() => onSaved?.()}
      />
    </DetailPagePadding>
  );
}
