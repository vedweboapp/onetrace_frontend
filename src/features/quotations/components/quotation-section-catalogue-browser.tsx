"use client";

import * as React from "react";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import { GroupAddItemsModal } from "@/features/groups/components/group-add-items-modal";
import { GroupAddSubgroupModal } from "@/features/groups/components/group-add-subgroup-modal";
import { GroupFormModal } from "@/features/groups/components/group-form-modal";
import type { Group, GroupItemRef, GroupSubgroup } from "@/features/groups/types/group.types";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import {
  catalogSellingPriceNumber,
  parseItemSellingPrice,
} from "@/features/items/utils/item-selling-price.util";
import { QuotationAddQuantityModal } from "@/features/quotations/components/quotation-add-quantity-modal";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import {
  EntityDataTable,
  entityCol,
  entityNameLinkClassName,
} from "@/shared/components/entity";
import { settingsDetailUserLabel } from "@/shared/components/settings/settings-detail-view";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { AddButton, AppButton, ListPageSearchField } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

const TABLE_FRAME =
  "flex h-[min(28rem,52vh)] min-h-[12rem] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-950/40";

export type CatalogueAddPayload = {
  itemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  isComposite: boolean;
  groupId: number | null;
  groupName: string | null;
};

type PathNode = {
  id: number;
  name: string;
  detail: Group | null;
};

type Props = {
  readOnly?: boolean;
  onAdd: (payload: CatalogueAddPayload) => void;
};

type LinkedRow = {
  id: number;
  name: string;
  sell: number;
  isComposite: boolean;
  ref: GroupItemRef;
};

type PendingAdd = {
  itemId: number;
  name: string;
  unitPrice: number;
  isComposite: boolean;
  groupId: number | null;
  groupName: string | null;
};

function itemLabel(ref: GroupItemRef, catalog?: Item): string {
  return (
    (typeof ref.item_name === "string" && ref.item_name.trim()) ||
    catalog?.name?.trim() ||
    `#${ref.item}`
  );
}

function itemUnitPrice(ref: GroupItemRef, catalog?: Item): number {
  const fromGroup = parseItemSellingPrice(ref.item_selling_price ?? ref.selling_price);
  if (fromGroup > 0) return fromGroup;
  return catalogSellingPriceNumber(catalog);
}

export function QuotationSectionCatalogueBrowser({ readOnly = false, onAdd }: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const tGroups = useTranslations("Dashboard.groups");
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";
  const dateFmt = useDashboardDateFormat();

  const [rootGroups, setRootGroups] = React.useState<Group[]>([]);
  const [catalogById, setCatalogById] = React.useState<Map<number, Item>>(() => new Map());
  const [path, setPath] = React.useState<PathNode[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [loadingDetail, setLoadingDetail] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [createGroupOpen, setCreateGroupOpen] = React.useState(false);
  const [addSubgroupOpen, setAddSubgroupOpen] = React.useState(false);
  const [addItemsOpen, setAddItemsOpen] = React.useState(false);
  const [pendingAdd, setPendingAdd] = React.useState<PendingAdd | null>(null);

  const loadRoots = React.useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const gRes = await fetchGroupsPage(1, 50, {
        search: q?.trim() || undefined,
      });
      setRootGroups(gRes.items);
    } catch {
      setRootGroups([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRoots();
  }, [loadRoots]);

  const tip = path.length > 0 ? path[path.length - 1]! : null;
  const subgroups: GroupSubgroup[] = tip?.detail?.subgroups ?? [];
  const itemRefs: GroupItemRef[] = tip?.detail?.items ?? [];

  const q = search.trim().toLowerCase();

  const filteredSubgroups = React.useMemo(() => {
    if (!q) return subgroups;
    return subgroups.filter((sg) => sg.name.toLowerCase().includes(q));
  }, [subgroups, q]);

  const linkedRows = React.useMemo<LinkedRow[]>(() => {
    const rows = itemRefs.map((ref) => {
      const catalog = catalogById.get(ref.item);
      return {
        id: ref.item,
        name: itemLabel(ref, catalog),
        sell: itemUnitPrice(ref, catalog),
        isComposite: Boolean(catalog?.is_composite),
        ref,
      };
    });
    if (!q) return rows;
    return rows.filter((row) => row.name.toLowerCase().includes(q));
  }, [itemRefs, catalogById, q]);

  async function openGroup(id: number, name: string, replaceFrom = path.length) {
    setLoadingDetail(true);
    try {
      const detail = await fetchGroup(id);
      const node: PathNode = {
        id: detail.id,
        name: detail.name?.trim() || name,
        detail,
      };
      setPath((prev) => [...prev.slice(0, replaceFrom), node]);
      setSearch("");

      const linked = detail.items ?? [];
      if (linked.length > 0) {
        try {
          const { items } = await fetchItemsPage(1, 50, { isActive: true });
          setCatalogById((prev) => {
            const next = new Map(prev);
            for (const row of items) next.set(row.id, row);
            return next;
          });
        } catch {
          /* keep existing map */
        }
      }
    } catch {
      /* keep path */
    } finally {
      setLoadingDetail(false);
    }
  }

  function goRoot() {
    setPath([]);
    setSearch("");
  }

  function truncateTo(index: number) {
    setPath((prev) => prev.slice(0, index + 1));
    setSearch("");
  }

  async function refreshTip() {
    if (!tip) return;
    await openGroup(tip.id, tip.name, path.length - 1);
  }

  const rootColumns = (() => {
    const c = entityCol<Group>();
    return [
      c.custom("name", tGroups("table.name"), (r) => (
        <button
          type="button"
          className={cn("truncate text-left font-semibold", entityNameLinkClassName)}
          onClick={(e) => {
            e.stopPropagation();
            void openGroup(r.id, r.name, 0);
          }}
        >
          {r.name}
        </button>
      )),
      c.date("created", tGroups("table.created"), (r) => r.created_at, dateFmt, {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.text("createdBy", tGroups("table.createdBy"), (r) => settingsDetailUserLabel(r.created_by), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
    ];
  })();

  const subgroupColumns = (() => {
    const c = entityCol<GroupSubgroup>();
    return [
      c.custom("name", tGroups("table.name"), (r) => (
        <button
          type="button"
          className={cn("truncate text-left font-semibold", entityNameLinkClassName)}
          onClick={(e) => {
            e.stopPropagation();
            void openGroup(r.id, r.name);
          }}
        >
          {r.name}
        </button>
      )),
    ];
  })();

  const tipId = tip?.id ?? null;
  const tipName = tip?.name ?? null;

  const itemColumns = React.useMemo(() => {
    const c = entityCol<LinkedRow>();
    return [
      c.primary("name", tGroups("table.name"), (r) => r.name),
      c.tabular("sell", tGroups("detail.colSell"), (r) => formatMoneyDisplay(r.sell, loc), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      ...(readOnly
        ? []
        : [
            c.actions("actions", t("partsLabourAddItem"), (r) => (
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  const catalog = catalogById.get(r.ref.item);
                  setPendingAdd({
                    itemId: r.ref.item,
                    name: r.name,
                    unitPrice: r.sell,
                    isComposite: Boolean(catalog?.is_composite ?? r.isComposite),
                    groupId: tipId,
                    groupName: tipName,
                  });
                }}
              >
                {t("partsLabourAddItem")}
              </AppButton>
            )),
          ]),
    ];
  }, [t, tGroups, loc, readOnly, tipId, tipName, catalogById]);

  return (
    <div className="space-y-3">
      <nav
        aria-label={t("groupPickerBreadcrumbAria")}
        className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400"
      >
        <button
          type="button"
          onClick={goRoot}
          className="rounded px-1.5 py-0.5 font-medium transition hover:bg-white hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {tGroups("title")}
        </button>
        {path.map((node, index) => {
          const isLast = index === path.length - 1;
          return (
            <React.Fragment key={node.id}>
              <ChevronRight className="size-3 shrink-0 text-slate-400" aria-hidden />
              <button
                type="button"
                disabled={isLast}
                onClick={() => truncateTo(index)}
                className={cn(
                  "max-w-[12rem] truncate rounded px-1.5 py-0.5 transition",
                  isLast
                    ? "font-semibold text-slate-800 dark:text-slate-100"
                    : "font-medium hover:bg-white hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100",
                )}
              >
                {node.name}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-center gap-2">
        <ListPageSearchField
          value={search}
          onCommit={(next) => {
            setSearch(next);
            if (path.length === 0) void loadRoots(next);
          }}
          className="min-w-[12rem] flex-1 sm:max-w-sm"
        />
        {!readOnly && path.length === 0 ? (
          <AddButton type="button" onClick={() => setCreateGroupOpen(true)}>
            {t("partsLabourCreateCatalogue")}
          </AddButton>
        ) : null}
        {!readOnly && tip ? (
          <>
            <AppButton type="button" variant="secondary" size="sm" onClick={() => setAddSubgroupOpen(true)}>
              {tGroups("detail.addSubgroup")}
            </AppButton>
            <AppButton type="button" variant="secondary" size="sm" onClick={() => setAddItemsOpen(true)}>
              {tGroups("detail.addItem")}
            </AppButton>
          </>
        ) : null}
      </div>

      {loading || loadingDetail ? (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-950/40">
          <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        </div>
      ) : path.length === 0 ? (
        <div className={TABLE_FRAME}>
          {rootGroups.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {t("partsLabourCatalogueEmpty")}
              </p>
              {!readOnly ? (
                <AppButton type="button" variant="secondary" size="sm" onClick={() => setCreateGroupOpen(true)}>
                  {t("partsLabourCreateCatalogue")}
                </AppButton>
              ) : null}
            </div>
          ) : (
            <EntityDataTable
              columns={rootColumns}
              rows={rootGroups}
              fillHeight
              hideTextModeToggle
              onRowClick={(row) => void openGroup(row.id, row.name, 0)}
            />
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {tGroups("detail.sectionSubgroups")}
            </h3>
            <div className={TABLE_FRAME}>
              {filteredSubgroups.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {tGroups("detail.subgroupsEmptyTitle")}
                  </p>
                  {!readOnly ? (
                    <AppButton type="button" variant="secondary" size="sm" onClick={() => setAddSubgroupOpen(true)}>
                      {tGroups("detail.addSubgroup")}
                    </AppButton>
                  ) : null}
                </div>
              ) : (
                <EntityDataTable
                  columns={subgroupColumns}
                  rows={filteredSubgroups}
                  fillHeight
                  hideTextModeToggle
                  onRowClick={(row) => void openGroup(row.id, row.name)}
                />
              )}
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t("partsLabourParts")}
            </h3>
            <div className={TABLE_FRAME}>
              {linkedRows.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
                  <p className="text-sm text-slate-500 dark:text-slate-400">{t("noItems")}</p>
                  {!readOnly ? (
                    <AppButton type="button" variant="secondary" size="sm" onClick={() => setAddItemsOpen(true)}>
                      {tGroups("detail.addItem")}
                    </AppButton>
                  ) : null}
                </div>
              ) : (
                <EntityDataTable columns={itemColumns} rows={linkedRows} fillHeight hideTextModeToggle />
              )}
            </div>
          </section>
        </div>
      )}

      <GroupFormModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        mode="create"
        group={null}
        navigateAfterSave={false}
        onSaved={() => void loadRoots(search)}
      />

      {tip ? (
        <>
          <GroupAddSubgroupModal
            open={addSubgroupOpen}
            parentId={tip.id}
            onClose={() => setAddSubgroupOpen(false)}
            onSaved={(createdId, name) => {
              void openGroup(createdId, name);
            }}
          />
          <GroupAddItemsModal
            open={addItemsOpen}
            groupId={tip.id}
            existingItems={itemRefs}
            onClose={() => setAddItemsOpen(false)}
            onSaved={() => {
              void refreshTip();
            }}
          />
        </>
      ) : null}

      <QuotationAddQuantityModal
        open={pendingAdd != null}
        itemName={pendingAdd?.name ?? ""}
        onClose={() => setPendingAdd(null)}
        onConfirm={(quantity) => {
          if (!pendingAdd) return;
          onAdd({
            itemId: pendingAdd.itemId,
            name: pendingAdd.name,
            unitPrice: pendingAdd.unitPrice,
            quantity,
            isComposite: pendingAdd.isComposite,
            groupId: pendingAdd.groupId,
            groupName: pendingAdd.groupName,
          });
          setPendingAdd(null);
        }}
      />
    </div>
  );
}
