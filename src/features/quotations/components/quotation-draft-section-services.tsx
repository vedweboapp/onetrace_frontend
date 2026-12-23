"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { fetchItem, fetchItemsPage } from "@/features/items/api/item.api";
import {
  fetchInventorySettings,
  fetchLabourRatesPage,
} from "@/features/settings/inventory/api/inventory-settings.api";
import type { LabourRate } from "@/features/settings/inventory/types/inventory-settings.types";
import type { Item } from "@/features/items/types/item.types";
import {
  parseItemNumber,
  resolveItemDefaultMarkup,
  suggestedItemSellPrice,
} from "@/features/items/utils/item-pricing.util";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import type { QuotationDraftServiceLine } from "@/features/quotations/types/quotation-draft.types";
import { LineDecimalInput, LineMoneyInput } from "@/features/quotations/components/quotation-draft-composite-lines";
import { draftServiceLineTotal } from "@/features/quotations/utils/quotation-draft-compute.util";
import { newQuotationDraftId } from "@/features/quotations/utils/quotation-draft-id.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { serviceLineSellPrice } from "@/features/quotations/utils/quotation-section-type.util";
import { useQuickCreate } from "@/shared/hooks/use-quick-create";
import { useQuickCreateReturn, type QuickCreateSelectApplied } from "@/shared/hooks/use-quick-create-return";
import {
  CheckmarkSelect,
  LineItemsAddBar,
  LineItemsAddButton,
  LineItemsCard,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
  LineItemsTotalBar,
  type LineItemsColumn,
} from "@/shared/ui";

type Props = {
  services: QuotationDraftServiceLine[];
  readOnly?: boolean;
  saving?: boolean;
  onChange: (next: QuotationDraftServiceLine[]) => void;
  /** Persist parent section draft before navigating to quick-create. */
  getFormDraft?: () => unknown;
  /** Restore parent section draft after returning from quick-create. */
  restoreFormDraft?: (draft: unknown) => void;
  /** When false, only the added labour lines are shown. */
  showAddForm?: boolean;
};

function serviceFromItem(
  row: Item,
  fallbackRate?: LabourRate | null,
  fallbackMarkup = 0,
): QuotationDraftServiceLine {
  const rawCost = parseItemNumber(row.cost_price);
  const cost = rawCost > 0 ? rawCost : parseItemNumber(fallbackRate?.base_pay_per_hour ?? fallbackRate?.rate);
  const itemMarkup = resolveItemDefaultMarkup(row);
  const defaultMarkup = itemMarkup > 0 ? itemMarkup : fallbackMarkup;
  const sell =
    parseItemNumber(row.selling_price) ||
    suggestedItemSellPrice(cost, defaultMarkup) ||
    serviceLineSellPrice(cost, defaultMarkup);
  return {
    id: newQuotationDraftId("svc"),
    item_id: row.id,
    item_name: row.name?.trim() || null,
    cost_price: cost,
    markup_percentage: defaultMarkup,
    default_markup: defaultMarkup,
    selling_price: sell,
    time_hours: parseItemNumber(row.installation_hours) > 0 ? parseItemNumber(row.installation_hours) : 1,
  };
}

function lineDefaultMarkup(row: QuotationDraftServiceLine): number {
  return typeof row.default_markup === "number" && Number.isFinite(row.default_markup) && row.default_markup >= 0
    ? row.default_markup
    : 0;
}

function clampQuoteMarkup(raw: number, floor: number): number {
  if (!Number.isFinite(raw) || raw < 0) return floor;
  return raw < floor ? floor : raw;
}

function lineHours(row: QuotationDraftServiceLine): number {
  return typeof row.time_hours === "number" && Number.isFinite(row.time_hours) && row.time_hours >= 0
    ? row.time_hours
    : 1;
}

export function QuotationDraftSectionServices({
  services,
  readOnly = false,
  saving = false,
  onChange,
  getFormDraft,
  restoreFormDraft,
  showAddForm = true,
}: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";
  const [options, setOptions] = React.useState<Item[]>([]);
  const [pickId, setPickId] = React.useState("");
  const [defaultLabourRate, setDefaultLabourRate] = React.useState<LabourRate | null>(null);
  const [defaultQuoteMarkup, setDefaultQuoteMarkup] = React.useState(0);
  const servicesRef = React.useRef(services);
  servicesRef.current = services;
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;

  const reloadOptions = React.useCallback(async () => {
    try {
      const { items } = await fetchItemsPage(1, 100, { dropdown: true, itemType: "service" });
      setOptions(items.filter((row) => resolveItemType(row.item_type) === "service"));
    } catch {
      setOptions([]);
    }
  }, []);

  React.useEffect(() => {
    if (readOnly) return;
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchItemsPage(1, 100, { dropdown: true, itemType: "service" });
        if (!cancelled) setOptions(items.filter((row) => resolveItemType(row.item_type) === "service"));
      } catch {
        if (!cancelled) setOptions([]);
      }
    })();
    (async () => {
      try {
        const [settings, ratesRes] = await Promise.all([
          fetchInventorySettings().catch(() => null),
          fetchLabourRatesPage(1, 50, { is_active: true, dropdown: true }).catch(() => ({ items: [] as LabourRate[] })),
        ]);
        if (cancelled) return;
        const rates = ratesRes.items;
        const picked =
          (settings?.default_labour_rate != null
            ? rates.find((r) => r.id === settings.default_labour_rate)
            : null) ??
          rates.find((r) => r.is_default) ??
          null;
        setDefaultLabourRate(picked);
        setDefaultQuoteMarkup(settings?.default_markup_percent ?? 0);
      } catch {
        if (!cancelled) setDefaultLabourRate(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [readOnly]);

  const usedItemIds = React.useMemo(() => {
    const ids = new Set<number>();
    for (const row of services) {
      if (row.item_id != null && row.item_id > 0) ids.add(row.item_id);
    }
    return ids;
  }, [services]);

  const selectOptions = React.useMemo(
    () => [
      { value: "", label: t("serviceSelect") },
      ...options
        .filter((row) => !usedItemIds.has(row.id))
        .map((row) => ({ value: String(row.id), label: row.name?.trim() || `#${row.id}` })),
    ],
    [options, t, usedItemIds],
  );

  const servicesTotal = services.reduce((acc, row) => acc + draftServiceLineTotal(row), 0);

  function addServiceFromId(id: number, catalog: Item[] = options) {
    if (!Number.isFinite(id) || id <= 0) return false;
    if (servicesRef.current.some((row) => row.item_id === id)) return false;
    const row = catalog.find((x) => x.id === id);
    if (!row) return false;
    onChangeRef.current([
      ...servicesRef.current,
      serviceFromItem(row, defaultLabourRate, defaultQuoteMarkup),
    ]);
    setPickId("");
    return true;
  }

  function addDefaultLabourLine() {
    if (!defaultLabourRate) return;
    const rate = parseItemNumber(defaultLabourRate.base_pay_per_hour ?? defaultLabourRate.rate);
    const markup = defaultQuoteMarkup;
    const sell = serviceLineSellPrice(rate, markup);
    onChangeRef.current([
      ...servicesRef.current,
      {
        id: newQuotationDraftId("svc"),
        item_id: null,
        item_name: defaultLabourRate.name,
        cost_price: rate,
        markup_percentage: markup,
        default_markup: markup,
        selling_price: sell,
        time_hours: 1,
      },
    ]);
  }

  function addService() {
    const id = Number.parseInt(pickId, 10);
    addServiceFromId(id);
  }

  function patchService(index: number, patch: Partial<QuotationDraftServiceLine>) {
    onChange(services.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function removeService(index: number) {
    onChange(services.filter((_, i) => i !== index));
  }

  const itemQuickCreate = useQuickCreate({
    kind: "item",
    itemType: "service",
    addDisabled: readOnly || saving,
    getFormDraft: readOnly ? undefined : getFormDraft,
  });

  const applyQuickCreateSelect = React.useCallback(({ selectTarget, selectId }: QuickCreateSelectApplied) => {
    if (selectTarget !== "item") return;
    const id = Number.parseInt(selectId, 10);
    if (!Number.isFinite(id) || id <= 0) return;
    void (async () => {
      try {
        const row = await fetchItem(id);
        setOptions((prev) => [...prev.filter((x) => x.id !== row.id), row]);
        // Preselect in the field so the user can confirm with "Add service".
        setPickId(String(id));
      } catch {
        try {
          const { items } = await fetchItemsPage(1, 100, { dropdown: true, itemType: "service" });
          const filtered = items.filter((x) => resolveItemType(x.item_type) === "service");
          setOptions(filtered);
          if (filtered.some((x) => x.id === id) || items.some((x) => x.id === id)) {
            setPickId(String(id));
          }
        } catch {
          // leave picker empty
        }
      }
    })();
  }, []);

  useQuickCreateReturn({
    restoreFormDraft: readOnly ? undefined : restoreFormDraft,
    onReloadOptions: readOnly ? undefined : reloadOptions,
    onApplySelect: readOnly ? () => {} : applyQuickCreateSelect,
  });

  if (!showAddForm && services.length === 0) return null;

  const columns: LineItemsColumn[] = [
    { id: "labour", header: t("serviceItem") },
    { id: "time", header: t("partsLabourColTime"), width: "w-[5.5rem]", align: "right" },
    { id: "cost", header: t("partsLabourColCostPrice"), width: "w-[7.5rem]", align: "right" },
    { id: "markup", header: t("partsLabourColMarkup"), width: "w-[6rem]", align: "right" },
    { id: "sell", header: t("partsLabourColSellPrice"), width: "w-[7.5rem]", align: "right" },
    { id: "total", header: t("lineTotal"), width: "w-[7rem]", align: "right" },
  ];
  const readCell = "block text-right tabular-nums text-slate-600 dark:text-slate-300";

  return (
    <LineItemsCard>
      {services.length > 0 ? (
        <LineItemsTable columns={columns} removable={!readOnly} minWidth="min-w-[46rem]">
          {services.map((row, index) => {
            const label =
              row.item_name?.trim() ||
              options.find((o) => o.id === row.item_id)?.name?.trim() ||
              (row.item_id != null ? `#${row.item_id}` : "—");
            const hours = lineHours(row);
            const editable = !readOnly;
            return (
              <LineItemsRow key={row.id}>
                <LineItemsCell className="font-medium text-slate-900 dark:text-slate-100">
                  <span className="block truncate">{label}</span>
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <LineDecimalInput
                      value={hours}
                      disabled={saving}
                      ariaLabel={t("serviceTimeHours")}
                      onCommit={(next) => patchService(index, { time_hours: next })}
                    />
                  ) : (
                    <span className={readCell}>{hours}</span>
                  )}
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <LineMoneyInput
                      value={row.cost_price}
                      disabled={saving}
                      ariaLabel={t("serviceCostPrice")}
                      onCommit={(cost) =>
                        patchService(index, {
                          cost_price: cost,
                          selling_price: serviceLineSellPrice(cost, row.markup_percentage),
                        })
                      }
                    />
                  ) : (
                    <span className={readCell}>{formatMoneyDisplay(row.cost_price, loc)}</span>
                  )}
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <LineDecimalInput
                      value={row.markup_percentage}
                      disabled={saving}
                      suffix="%"
                      ariaLabel={t("serviceMarkup")}
                      onCommit={(raw) => {
                        const markup = clampQuoteMarkup(raw, lineDefaultMarkup(row));
                        patchService(index, {
                          markup_percentage: markup,
                          selling_price: serviceLineSellPrice(row.cost_price, markup),
                        });
                      }}
                    />
                  ) : (
                    <span className={readCell}>{row.markup_percentage}%</span>
                  )}
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <LineMoneyInput
                      value={row.selling_price}
                      disabled={saving}
                      ariaLabel={t("serviceSellPrice")}
                      onCommit={(sell) => patchService(index, { selling_price: sell })}
                    />
                  ) : (
                    <span className={readCell}>{formatMoneyDisplay(row.selling_price, loc)}</span>
                  )}
                </LineItemsCell>
                <LineItemsCell align="right" className="font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                  {formatMoneyDisplay(draftServiceLineTotal(row), loc)}
                </LineItemsCell>
                {!readOnly ? (
                  <LineItemsRemoveCell
                    label={t("serviceRemove")}
                    disabled={saving}
                    onRemove={() => removeService(index)}
                  />
                ) : null}
              </LineItemsRow>
            );
          })}
        </LineItemsTable>
      ) : null}

      {!readOnly && showAddForm && services.length === 0 ? (
        <LineItemsAddBar className="border-t-0">
          <div className="w-full sm:w-72">
            <CheckmarkSelect
              listLabel={t("serviceItem")}
              buttonAriaLabel={t("serviceItem")}
              options={selectOptions}
              value={pickId}
              disabled={saving}
              searchable
              size="sm"
              className="w-full"
              emptyLabel={t("serviceSelect")}
              onChange={setPickId}
              onAdd={itemQuickCreate.onAdd}
              addAriaLabel={itemQuickCreate.addAriaLabel}
              addLabel={itemQuickCreate.addLabel}
            />
          </div>
          <LineItemsAddButton disabled={saving || !pickId} onClick={addService}>
            {t("serviceAdd")}
          </LineItemsAddButton>
          {defaultLabourRate ? (
            <LineItemsAddButton disabled={saving} onClick={addDefaultLabourLine}>
              {`+ ${defaultLabourRate.name} (${formatMoneyDisplay(parseItemNumber(defaultLabourRate.base_pay_per_hour ?? defaultLabourRate.rate), loc)}/hr)`}
            </LineItemsAddButton>
          ) : null}
        </LineItemsAddBar>
      ) : null}

      {services.length === 0 && showAddForm ? (
        <p className="border-t border-slate-100 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {t("serviceEmpty")}
        </p>
      ) : null}

      {!readOnly && showAddForm && services.length > 0 ? (
        <LineItemsAddBar>
          <div className="w-full sm:w-72">
            <CheckmarkSelect
              listLabel={t("serviceItem")}
              buttonAriaLabel={t("serviceItem")}
              options={selectOptions}
              value={pickId}
              disabled={saving}
              searchable
              size="sm"
              className="w-full"
              emptyLabel={t("serviceSelect")}
              onChange={setPickId}
              onAdd={itemQuickCreate.onAdd}
              addAriaLabel={itemQuickCreate.addAriaLabel}
              addLabel={itemQuickCreate.addLabel}
            />
          </div>
          <LineItemsAddButton disabled={saving || !pickId} onClick={addService}>
            {t("serviceAdd")}
          </LineItemsAddButton>
          {defaultLabourRate ? (
            <LineItemsAddButton disabled={saving} onClick={addDefaultLabourLine}>
              {`+ ${defaultLabourRate.name} (${formatMoneyDisplay(parseItemNumber(defaultLabourRate.base_pay_per_hour ?? defaultLabourRate.rate), loc)}/hr)`}
            </LineItemsAddButton>
          ) : null}
        </LineItemsAddBar>
      ) : null}

      {services.length > 0 ? (
        <LineItemsTotalBar label={t("serviceTotal")} amount={formatMoneyDisplay(servicesTotal, loc)} />
      ) : null}
    </LineItemsCard>
  );
}
