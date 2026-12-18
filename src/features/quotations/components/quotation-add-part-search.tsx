"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Search } from "lucide-react";
import { fetchGroupsPage } from "@/features/groups/api/group.api";
import type { GroupItemRef } from "@/features/groups/types/group.types";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import { parseItemNumber } from "@/features/items/utils/item-pricing.util";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";
import { cn } from "@/core/utils/http.util";

export type AddPartSource = "catalogue" | "prebuild" | "oneoff";

export type AddPartPick = {
  itemId: number;
  name: string;
  unitPrice: number;
  costPrice: number;
  markupPercentage: number;
  defaultMarkup: number;
  installationHours: number;
  isComposite: boolean;
  groupId?: number | null;
  groupName?: string | null;
};

type Option = AddPartPick & { key: string; subtitle?: string };

const MAX_RESULTS = 60;

function pickFromItem(row: Item, extra?: { groupId?: number; groupName?: string; sell?: number }): AddPartPick {
  const pricing = quotationDraftLineCatalogPricing(row, extra?.sell);
  return {
    itemId: row.id,
    name: row.name?.trim() || `#${row.id}`,
    unitPrice: pricing.sellingPrice,
    costPrice: pricing.costPrice,
    markupPercentage: pricing.markupPercentage,
    defaultMarkup: pricing.defaultMarkup,
    installationHours: pricing.installationHours,
    isComposite: Boolean(row.is_composite),
    groupId: extra?.groupId ?? null,
    groupName: extra?.groupName ?? null,
  };
}

/** Search box with source radios (Catalogue / Prebuild / One-off) that adds a part on click. */
export function QuotationAddPartSearch({
  onPick,
  disabled,
}: {
  onPick: (pick: AddPartPick) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("Dashboard.quotations.draft");
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [source, setSource] = React.useState<AddPartSource>("catalogue");
  const [items, setItems] = React.useState<Item[]>([]);
  const [catalogue, setCatalogue] = React.useState<
    Array<{ entry: GroupItemRef; groupId: number; groupName: string }>
  >([]);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    (async () => {
      const [itemsRes, groupsRes] = await Promise.allSettled([
        fetchItemsPage(1, 200, { isActive: true, dropdown: true }),
        fetchGroupsPage(1, 200, { dropdown: true }),
      ]);
      if (cancelled) return;
      if (itemsRes.status === "fulfilled") {
        setItems(itemsRes.value.items.filter((row) => resolveItemType(row.item_type) !== "service" || row.is_composite));
      }
      if (groupsRes.status === "fulfilled") {
        const rows: Array<{ entry: GroupItemRef; groupId: number; groupName: string }> = [];
        for (const g of groupsRes.value.items) {
          for (const entry of g.items ?? []) rows.push({ entry, groupId: g.id, groupName: g.name });
          for (const sub of g.subgroups ?? []) {
            for (const entry of sub.items ?? []) rows.push({ entry, groupId: sub.id, groupName: sub.name });
          }
        }
        setCatalogue(rows);
      }
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, loaded]);

  React.useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const itemById = React.useMemo(() => new Map(items.map((row) => [row.id, row])), [items]);

  const options = React.useMemo<Option[]>(() => {
    const q = query.trim().toLowerCase();
    const match = (name: string) => !q || name.toLowerCase().includes(q);
    const out: Option[] = [];
    if (source === "catalogue") {
      const seen = new Set<string>();
      for (const { entry, groupId, groupName } of catalogue) {
        const row = itemById.get(entry.item);
        const name = entry.item_name?.trim() || row?.name?.trim() || `#${entry.item}`;
        if (!match(name) && !match(entry.abbreviation ?? "")) continue;
        const key = `${groupId}-${entry.item}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const sell = parseItemNumber(entry.item_selling_price ?? entry.selling_price);
        const base = row
          ? pickFromItem(row, { groupId, groupName, sell: sell > 0 ? sell : undefined })
          : {
              ...pickFromItem({ id: entry.item, name } as Item, { groupId, groupName, sell }),
              isComposite: true,
            };
        out.push({ ...base, name, key, subtitle: groupName });
        if (out.length >= MAX_RESULTS) break;
      }
      return out;
    }
    for (const row of items) {
      const isPrebuild = Boolean(row.is_composite);
      if (source === "prebuild" ? !isPrebuild : isPrebuild) continue;
      const name = row.name?.trim() || `#${row.id}`;
      if (!match(name) && !match(String(row.sku ?? ""))) continue;
      out.push({ ...pickFromItem(row), key: String(row.id), subtitle: row.sku ? String(row.sku) : undefined });
      if (out.length >= MAX_RESULTS) break;
    }
    return out;
  }, [catalogue, itemById, items, query, source]);

  const sources: Array<{ id: AddPartSource; label: string }> = [
    { id: "catalogue", label: t("partsLabourTabCatalogue") },
    { id: "prebuild", label: t("partsLabourTabPrebuild") },
    { id: "oneoff", label: t("partsLabourSourceOneOff") },
  ];

  return (
    <div ref={rootRef} className="relative w-full sm:w-80">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          type="text"
          value={query}
          disabled={disabled}
          placeholder={t("partsLabourAddPartPlaceholder")}
          aria-label={t("partsLabourAddPartPlaceholder")}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>
      {open ? (
        <div className="absolute right-0 z-50 mt-1 w-full min-w-[22rem] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-950">
          <div
            role="radiogroup"
            aria-label={t("partsLabourAddPartSourceAria")}
            className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900/70"
          >
            {sources.map((s) => (
              <label key={s.id} className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-200">
                <input
                  type="radio"
                  name="add-part-source"
                  checked={source === s.id}
                  onChange={() => setSource(s.id)}
                  className="size-3.5 accent-blue-600"
                />
                {s.label}
              </label>
            ))}
          </div>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {!loaded ? (
              <li className="px-3 py-3 text-sm text-slate-500">{t("partsLabourAddPartLoading")}</li>
            ) : options.length === 0 ? (
              <li className="px-3 py-3 text-sm text-slate-500">{t("partsLabourAddPartEmpty")}</li>
            ) : (
              options.map((opt) => (
                <li key={opt.key}>
                  <button
                    type="button"
                    onClick={() => {
                      const { key: _key, subtitle: _sub, ...pick } = opt;
                      onPick(pick);
                      setQuery("");
                      setOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition hover:bg-blue-50 dark:hover:bg-slate-900",
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-slate-900 dark:text-slate-100">{opt.name}</span>
                      {opt.subtitle ? (
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{opt.subtitle}</span>
                      ) : null}
                    </span>
                    {opt.installationHours > 0 ? (
                      <span className="shrink-0 text-xs tabular-nums text-slate-400">
                        {t("serviceHoursShort", { hours: opt.installationHours })}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
