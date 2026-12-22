"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import type { Group, GroupItemRef } from "@/features/groups/types/group.types";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import { fetchCompositeItemsPage } from "@/features/composite-items/api/composite-item.api";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { parseItemNumber } from "@/features/items/utils/item-pricing.util";
import { cn } from "@/core/utils/http.util";

export type ItemSource = "catalogue" | "prebuild" | "item";

export type ItemSourcePick = {
  itemId: number;
  name: string;
  /** Full item row when loaded (pricing, hours, composite flag). */
  item: Item | null;
  source: ItemSource;
  groupId?: number | null;
  groupName?: string | null;
  /** Sell price stored on the catalogue entry, when present. */
  catalogueSell?: number;
};

type CatalogueRow = { entry: GroupItemRef; groupId: number; groupName: string };

type Option = ItemSourcePick & { key: string; subtitle?: string; hours: number };

const MAX_RESULTS = 80;
const PANEL_MIN_WIDTH = 352;
const PANEL_MAX_HEIGHT = 340;
/** Above AppModal (`z-[9999999]`). */
const PANEL_Z_INDEX = 10_000_001;
const MAX_GROUP_DETAIL_FETCH = 40;

function collectCatalogueRows(groups: Group[]): CatalogueRow[] {
  const rows: CatalogueRow[] = [];
  for (const g of groups) {
    for (const entry of g.items ?? []) rows.push({ entry, groupId: g.id, groupName: g.name });
    for (const sub of g.subgroups ?? []) {
      for (const entry of sub.items ?? []) rows.push({ entry, groupId: sub.id, groupName: sub.name });
    }
  }
  return rows;
}

/**
 * Search box whose dropdown has source radios (Catalogue / Prebuild / Item) and adds on click.
 * Prebuild = `is_composite` items; Item = every non-composite item (goods and labour).
 */
export function ItemSourceSearch({
  sources,
  onPick,
  excludeIds,
  itemType,
  disabled,
  placeholder,
  className,
}: {
  sources: ItemSource[];
  onPick: (pick: ItemSourcePick) => void;
  excludeIds?: ReadonlySet<number>;
  /** Optional filter for non-composite items: `"goods"` (non-service) or `"service"` (labour). */
  itemType?: "goods" | "service";
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const t = useTranslations("Dashboard.common.itemSourceSearch");
  const rootRef = React.useRef<HTMLDivElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const [panelStyle, setPanelStyle] = React.useState<React.CSSProperties | null>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [source, setSource] = React.useState<"all" | ItemSource>(
    sources.length > 1 ? "all" : (sources[0] ?? "item"),
  );
  const [items, setItems] = React.useState<Item[]>([]);
  const [prebuilds, setPrebuilds] = React.useState<CompositeItem[]>([]);
  const [catalogue, setCatalogue] = React.useState<CatalogueRow[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const wantsCatalogue = sources.includes("catalogue");
  const wantsPrebuild = sources.includes("prebuild") || wantsCatalogue;
  const wantsItem = sources.includes("item") || wantsCatalogue;

  React.useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    (async () => {
      const [itemsRes, prebuildsRes, groupsRes] = await Promise.allSettled([
        wantsItem ? fetchItemsPage(1, 200, { isActive: true, isComposite: false, dropdown: true }) : Promise.resolve(null),
        wantsPrebuild ? fetchCompositeItemsPage(1, 200, { dropdown: true }) : Promise.resolve(null),
        wantsCatalogue ? fetchGroupsPage(1, 200, { dropdown: true }) : Promise.resolve(null),
      ]);
      if (cancelled) return;
      if (itemsRes.status === "fulfilled" && itemsRes.value) setItems(itemsRes.value.items);
      if (prebuildsRes.status === "fulfilled" && prebuildsRes.value) setPrebuilds(prebuildsRes.value.items);
      if (wantsCatalogue && groupsRes.status === "fulfilled" && groupsRes.value) {
        let groups = groupsRes.value.items;
        // List payloads may omit linked items; load details for those groups.
        const missing = groups.filter((g) => g.items == null).slice(0, MAX_GROUP_DETAIL_FETCH);
        if (missing.length > 0) {
          const details = await Promise.allSettled(missing.map((g) => fetchGroup(g.id)));
          if (cancelled) return;
          const byId = new Map<number, Group>();
          details.forEach((d) => {
            if (d.status === "fulfilled") byId.set(d.value.id, d.value);
          });
          groups = groups.map((g) => byId.get(g.id) ?? g);
        }
        setCatalogue(collectCatalogueRows(groups));
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, loaded, wantsCatalogue, wantsItem, wantsPrebuild]);

  React.useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      const target = e.target as Node;
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  React.useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.max(rect.width, PANEL_MIN_WIDTH);
      const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
      const spaceBelow = window.innerHeight - rect.bottom;
      const above = spaceBelow < PANEL_MAX_HEIGHT && rect.top > spaceBelow;
      setPanelStyle({
        position: "fixed",
        left,
        width,
        zIndex: PANEL_Z_INDEX,
        ...(above ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const itemById = React.useMemo(() => {
    const map = new Map<number, Item>();
    for (const row of items) map.set(row.id, row);
    for (const row of prebuilds) map.set(row.id, row as unknown as Item);
    return map;
  }, [items, prebuilds]);

  const options = React.useMemo<Option[]>(() => {
    const q = query.trim().toLowerCase();
    const match = (...values: Array<string | null | undefined>) =>
      !q || values.some((v) => (v ?? "").toLowerCase().includes(q));
    const out: Option[] = [];

    if (source === "catalogue") {
      const seen = new Set<string>();
      for (const { entry, groupId, groupName } of catalogue) {
        if (excludeIds?.has(entry.item)) continue;
        const row = itemById.get(entry.item) ?? null;
        const name = entry.item_name?.trim() || row?.name?.trim() || `#${entry.item}`;
        if (!match(name, entry.abbreviation, groupName)) continue;
        const key = `${groupId}-${entry.item}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const sell = parseItemNumber(entry.item_selling_price ?? entry.selling_price);
        out.push({
          key,
          itemId: entry.item,
          name,
          item: row,
          source,
          groupId,
          groupName,
          catalogueSell: sell > 0 ? sell : undefined,
          subtitle: groupName,
          hours: parseItemNumber(row?.installation_hours),
        });
        if (out.length >= MAX_RESULTS) break;
      }
      return out;
    }

    const appendItems = (list: Item[], rowSource: ItemSource, seenIds: Set<number>) => {
      for (const row of list) {
        if (excludeIds?.has(row.id) || seenIds.has(row.id)) continue;
        if (rowSource === "item" && itemType) {
          const isLabour = row.item_type === "service";
          if (itemType === "service" && !isLabour) continue;
          if (itemType === "goods" && isLabour) continue;
        }
        const name = row.name?.trim() || `#${row.id}`;
        if (!match(name, row.sku != null ? String(row.sku) : "")) continue;
        seenIds.add(row.id);
        out.push({
          key: `${rowSource}-${row.id}`,
          itemId: row.id,
          name,
          item: row,
          source: rowSource,
          subtitle: row.sku ? String(row.sku) : undefined,
          hours: parseItemNumber(row.installation_hours),
        });
        if (out.length >= MAX_RESULTS) break;
      }
    };

    if (source === "all") {
      const seenIds = new Set<number>();
      if (sources.includes("prebuild")) appendItems(prebuilds as unknown as Item[], "prebuild", seenIds);
      if (sources.includes("item") && out.length < MAX_RESULTS) appendItems(items, "item", seenIds);
      if (sources.includes("catalogue") && out.length < MAX_RESULTS) {
        for (const { entry, groupId, groupName } of catalogue) {
          if (excludeIds?.has(entry.item) || seenIds.has(entry.item)) continue;
          const row = itemById.get(entry.item) ?? null;
          const name = entry.item_name?.trim() || row?.name?.trim() || `#${entry.item}`;
          if (!match(name, entry.abbreviation, groupName)) continue;
          seenIds.add(entry.item);
          const sell = parseItemNumber(entry.item_selling_price ?? entry.selling_price);
          out.push({
            key: `cat-${groupId}-${entry.item}`,
            itemId: entry.item,
            name,
            item: row,
            source: "catalogue",
            groupId,
            groupName,
            catalogueSell: sell > 0 ? sell : undefined,
            subtitle: groupName,
            hours: parseItemNumber(row?.installation_hours),
          });
          if (out.length >= MAX_RESULTS) break;
        }
      }
      return out;
    }

    const list: Item[] = source === "prebuild" ? (prebuilds as unknown as Item[]) : items;
    appendItems(list, source, new Set<number>());
    return out;
  }, [catalogue, excludeIds, itemById, items, prebuilds, query, source, sources]);

  const labels: Record<"all" | ItemSource, string> = {
    all: "All",
    catalogue: t("catalogue"),
    prebuild: t("prebuild"),
    item: t("item"),
  };
  const radioSources: Array<"all" | ItemSource> = sources.length > 1 ? ["all", ...sources] : sources;

  return (
    <div ref={rootRef} className={cn("relative w-full sm:w-80", className)}>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          aria-hidden
        />
        <input
          type="text"
          value={query}
          disabled={disabled}
          placeholder={placeholder ?? t("placeholder")}
          aria-label={placeholder ?? t("placeholder")}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          className="h-9 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-sm text-slate-900 outline-none transition focus:border-[color:var(--dash-accent,#111111)] focus:ring-2 focus:ring-[color:var(--dash-accent,#111111)]/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>
      {open && panelStyle && typeof document !== "undefined" ? createPortal(
        <div
          ref={panelRef}
          style={panelStyle}
          className="overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-950"
        >
          {sources.length > 1 ? (
            <div
              role="radiogroup"
              aria-label={t("sourceAria")}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900/70"
            >
              {radioSources.map((s) => (
                <label
                  key={s}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200"
                >
                  <input
                    type="radio"
                    checked={source === s}
                    onChange={() => setSource(s)}
                    className="size-3.5 accent-blue-600"
                  />
                  {labels[s]}
                </label>
              ))}
            </div>
          ) : null}
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {!loaded ? (
              <li className="px-3 py-3 text-sm text-slate-500">{t("loading")}</li>
            ) : options.length === 0 ? (
              <li className="px-3 py-3 text-sm text-slate-500">{t("empty")}</li>
            ) : (
              options.map((opt) => (
                <li key={opt.key}>
                  <button
                    type="button"
                    onClick={() => {
                      const { key: _key, subtitle: _sub, hours: _hours, ...pick } = opt;
                      onPick(pick);
                      setQuery("");
                      setOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition hover:bg-blue-50 dark:hover:bg-slate-900"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-slate-900 dark:text-slate-100">{opt.name}</span>
                      {opt.subtitle ? (
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {opt.subtitle}
                        </span>
                      ) : null}
                    </span>
                    {opt.hours > 0 ? (
                      <span className="shrink-0 text-xs tabular-nums text-slate-400">
                        {t("hours", { hours: opt.hours })}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
