"use client";

import * as React from "react";
import { ChevronRight, Folder, Package, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import type { Group, GroupItemRef, GroupSubgroup } from "@/features/groups/types/group.types";
import { isSelectableParentGroup } from "@/features/groups/utils/group-parent-payload.util";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import {
  catalogSellingPriceNumber,
  parseItemSellingPrice,
} from "@/features/items/utils/item-selling-price.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { AppButton, DataTableRowActionsMenu, ListPageSearchField } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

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
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";

  const [rootGroups, setRootGroups] = React.useState<Group[]>([]);
  const [catalogById, setCatalogById] = React.useState<Map<number, Item>>(() => new Map());
  const [path, setPath] = React.useState<PathNode[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [qtyByItem, setQtyByItem] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [gRes, iRes] = await Promise.all([
          fetchGroupsPage(1, 20, { dropdown: true }),
          fetchItemsPage(1, 20, { isActive: true, dropdown: true }),
        ]);
        if (cancelled) return;
        setRootGroups(gRes.items.filter((g) => isSelectableParentGroup(g)));
        setCatalogById(new Map(iRes.items.map((row) => [row.id, row])));
      } catch {
        if (!cancelled) {
          setRootGroups([]);
          setCatalogById(new Map());
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const tip = path.length > 0 ? path[path.length - 1]! : null;
  const subgroups: GroupSubgroup[] = tip?.detail?.subgroups ?? [];
  const itemRefs: GroupItemRef[] = tip?.detail?.items ?? [];

  const q = search.trim().toLowerCase();
  const filteredSubgroups = React.useMemo(() => {
    if (!q) return subgroups;
    return subgroups.filter((sg) => sg.name.toLowerCase().includes(q));
  }, [subgroups, q]);

  const filteredItems = React.useMemo(() => {
    if (!q) return itemRefs;
    return itemRefs.filter((ref) => {
      const catalog = catalogById.get(ref.item);
      return itemLabel(ref, catalog).toLowerCase().includes(q);
    });
  }, [itemRefs, catalogById, q]);

  const filteredRoots = React.useMemo(() => {
    if (!q) return rootGroups;
    return rootGroups.filter((g) => g.name.toLowerCase().includes(q));
  }, [rootGroups, q]);

  async function openGroup(id: number, name: string, replaceFrom = path.length) {
    setLoading(true);
    try {
      const detail = await fetchGroup(id);
      const node: PathNode = {
        id: detail.id,
        name: detail.name?.trim() || name,
        detail,
      };
      setPath((prev) => [...prev.slice(0, replaceFrom), node]);
      setSearch("");
    } catch {
      /* keep path */
    } finally {
      setLoading(false);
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

  function addRef(ref: GroupItemRef) {
    if (readOnly) return;
    const catalog = catalogById.get(ref.item);
    const qty = Math.max(1, Number.parseFloat(qtyByItem[ref.item] ?? "1") || 1);
    const unit = itemUnitPrice(ref, catalog);
    onAdd({
      itemId: ref.item,
      name: itemLabel(ref, catalog),
      unitPrice: unit,
      quantity: qty,
      isComposite: Boolean(catalog?.is_composite),
      groupId: tip?.id ?? null,
      groupName: tip?.name ?? null,
    });
    setQtyByItem((prev) => ({ ...prev, [ref.item]: "1" }));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ListPageSearchField
          value={search}
          onCommit={setSearch}
          className="min-w-[12rem] flex-1 sm:max-w-sm"
        />
      </div>

      <nav
        aria-label={t("groupPickerBreadcrumbAria")}
        className="flex flex-wrap items-center gap-1 text-xs text-slate-500 dark:text-slate-400"
      >
        <button
          type="button"
          onClick={goRoot}
          className="rounded px-1.5 py-0.5 font-medium transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {t("partsLabourCatalogueRoot")}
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
                    : "font-medium hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100",
                )}
              >
                {node.name}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      {loading ? (
        <div className="space-y-2">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
        </div>
      ) : path.length === 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {t("partsLabourCatalogueFolders")}
          </h3>
          {filteredRoots.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("partsLabourCatalogueEmpty")}</p>
          ) : (
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {filteredRoots.map((g) => (
                <li key={g.id} className="flex items-center gap-3 px-3 py-2.5">
                  <Folder className="size-4 shrink-0 text-slate-400" aria-hidden />
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                    onClick={() => void openGroup(g.id, g.name, 0)}
                  >
                    {g.name}
                  </button>
                  <DataTableRowActionsMenu
                    menuAriaLabel={t("rowActions")}
                    items={[
                      {
                        id: "open",
                        label: t("partsLabourOpenFolder"),
                        icon: Folder,
                        onSelect: () => void openGroup(g.id, g.name, 0),
                      },
                    ]}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredSubgroups.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {t("partsLabourSubgroups")}
              </h3>
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {filteredSubgroups.map((sg) => (
                  <li key={sg.id} className="flex items-center gap-3 px-3 py-2.5">
                    <Folder className="size-4 shrink-0 text-slate-400" aria-hidden />
                    <button
                      type="button"
                      className="min-w-0 flex-1 truncate text-left text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
                      onClick={() => void openGroup(sg.id, sg.name)}
                    >
                      {sg.name}
                    </button>
                    <DataTableRowActionsMenu
                      menuAriaLabel={t("rowActions")}
                      items={[
                        {
                          id: "open",
                          label: t("partsLabourOpenFolder"),
                          icon: Folder,
                          onSelect: () => void openGroup(sg.id, sg.name),
                        },
                      ]}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {t("partsLabourParts")}
            </h3>
            {filteredItems.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("noItems")}</p>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {filteredItems.map((ref) => {
                  const catalog = catalogById.get(ref.item);
                  const label = itemLabel(ref, catalog);
                  const price = itemUnitPrice(ref, catalog);
                  return (
                    <li
                      key={ref.item}
                      className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap"
                    >
                      <Package className="size-4 shrink-0 text-slate-400" aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-50">
                          {label}
                        </p>
                        <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {formatMoneyDisplay(price, loc)}
                        </p>
                      </div>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={qtyByItem[ref.item] ?? "1"}
                        disabled={readOnly}
                        onChange={(e) =>
                          setQtyByItem((prev) => ({ ...prev, [ref.item]: e.target.value }))
                        }
                        className="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-900"
                        aria-label={t("qty")}
                      />
                      <AppButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={readOnly}
                        className="gap-1"
                        onClick={() => addRef(ref)}
                      >
                        <Plus className="size-3.5" aria-hidden />
                        {t("partsLabourAddItem")}
                      </AppButton>
                      <DataTableRowActionsMenu
                        menuAriaLabel={t("rowActions")}
                        items={[
                          {
                            id: "add",
                            label: t("partsLabourAddItem"),
                            icon: Plus,
                            onSelect: () => addRef(ref),
                          },
                        ]}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
