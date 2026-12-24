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
  NumericInput,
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

export function computeLabourClientCharge(row: Item, fallbackBasePay = 0): number {
  const basePay =
    parseItemNumber(row.base_pay_per_hour) || parseItemNumber(row.cost_price) || fallbackBasePay;
  const explicitClient = parseItemNumber(row.client_charge_per_hour);
  if (explicitClient > 0) return explicitClient;
  const addCharge = (type: string | null | undefined, raw: string | number | null | undefined) => {
    const n = parseItemNumber(raw);
    if (n <= 0) return 0;
    return type === "fixed" ? n : (basePay * n) / 100;
  };
  const computed =
    Math.round(
      (basePay +
        addCharge(row.benefit_cost_per_hour_type, row.benefit_cost_per_hour) +
        addCharge(row.margin_cost_per_hour_type, row.margin_cost_per_hour) +
        addCharge(row.other_charges_per_hour_type, row.other_charges_per_hour)) *
        100,
    ) / 100;
  if (computed > 0) return computed;
  return parseItemNumber(row.selling_price);
}

export function serviceFromItem(
  row: Item,
  fallbackRate?: LabourRate | null,
  fallbackMarkup = 0,
): QuotationDraftServiceLine {
  const rawCost = parseItemNumber(row.base_pay_per_hour) || parseItemNumber(row.cost_price);
  const cost = rawCost > 0 ? rawCost : parseItemNumber(fallbackRate?.base_pay_per_hour ?? fallbackRate?.rate);
  const itemMarkup = resolveItemDefaultMarkup(row);
  const defaultMarkup = itemMarkup > 0 ? itemMarkup : fallbackMarkup;
  const sell =
    computeLabourClientCharge(row, cost) ||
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

  const [detailedById, setDetailedById] = React.useState<Record<number, Item>>({});
  const fetchedIdsRef = React.useRef<Set<number>>(new Set());
  const [labourEdits, setLabourEdits] = React.useState<
    Record<
      string,
      {
        benefitCost?: string;
        benefitType?: "percentage" | "fixed";
        marginCost?: string;
        marginType?: "percentage" | "fixed";
        otherCost?: string;
        otherType?: "percentage" | "fixed";
      }
    >
  >({});

  React.useEffect(() => {
    for (const s of services) {
      const id = s.item_id;
      if (id == null || id <= 0 || fetchedIdsRef.current.has(id)) continue;
      fetchedIdsRef.current.add(id);
      void fetchItem(id)
        .then((full) => {
          setDetailedById((prev) => ({ ...prev, [full.id]: full }));
          const computed = computeLabourClientCharge(full);
          if (computed > 0) {
            const current = servicesRef.current;
            const needsSync = current.some((row) => row.item_id === full.id && (row.selling_price ?? 0) <= 0);
            if (needsSync) {
              onChangeRef.current(
                current.map((row) =>
                  row.item_id === full.id && (row.selling_price ?? 0) <= 0
                    ? {
                        ...row,
                        cost_price: parseItemNumber(full.base_pay_per_hour) || parseItemNumber(full.cost_price) || row.cost_price,
                        selling_price: computed,
                      }
                    : row,
                ),
              );
            }
          }
        })
        .catch(() => {});
    }
  }, [services]);

  if (!showAddForm && services.length === 0) return null;

  const columns: LineItemsColumn[] = [
    { id: "labour", header: t("serviceItem"), width: "w-[14rem]" },
    { id: "basePay", header: "Base Pay/hr", width: "w-[8rem]", align: "right" },
    { id: "benefit", header: "Benefit/hr", width: "w-[9.5rem]", align: "right" },
    { id: "margin", header: "Margin/hr", width: "w-[9.5rem]", align: "right" },
    { id: "other", header: "Other/hr", width: "w-[9.5rem]", align: "right" },
    { id: "clientCharge", header: "Client Charge/hr", width: "w-[9rem]", align: "right" },
    { id: "time", header: "Install Hrs", width: "w-[6.5rem]", align: "center" },
    { id: "total", header: t("lineTotal"), width: "w-[8rem]", align: "right" },
  ];
  const readCell = "block text-right whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300";

  return (
    <LineItemsCard>
      {services.length > 0 ? (
        <LineItemsTable columns={columns} removable={!readOnly} minWidth="min-w-[78rem]">
          {services.map((row, index) => {
            const fullItem =
              (row.item_id != null ? detailedById[row.item_id] : undefined) ??
              options.find((o) => o.id === row.item_id);
            const label =
              row.item_name?.trim() ||
              fullItem?.name?.trim() ||
              (row.item_id != null ? `#${row.item_id}` : "—");
            const hours = lineHours(row);
            const editable = !readOnly;
            const basePay =
              fullItem?.base_pay_per_hour != null && fullItem.base_pay_per_hour !== ""
                ? Number(fullItem.base_pay_per_hour)
                : row.cost_price;
            const baseN = Number.isFinite(basePay) && basePay >= 0 ? basePay : 0;
            const ed = labourEdits[row.id] ?? {};
            const bType: "percentage" | "fixed" =
              ed.benefitType ?? (fullItem?.benefit_cost_per_hour_type === "fixed" ? "fixed" : "percentage");
            const bVal =
              ed.benefitCost ?? (fullItem?.benefit_cost_per_hour != null ? String(fullItem.benefit_cost_per_hour) : "");
            const mType: "percentage" | "fixed" =
              ed.marginType ?? (fullItem?.margin_cost_per_hour_type === "fixed" ? "fixed" : "percentage");
            const mVal =
              ed.marginCost ?? (fullItem?.margin_cost_per_hour != null ? String(fullItem.margin_cost_per_hour) : "");
            const oType: "percentage" | "fixed" =
              ed.otherType ?? (fullItem?.other_charges_per_hour_type === "fixed" ? "fixed" : "percentage");
            const oVal =
              ed.otherCost ?? (fullItem?.other_charges_per_hour != null ? String(fullItem.other_charges_per_hour) : "");

            const recomputeClient = (
              bt: "percentage" | "fixed",
              bv: string,
              mt: "percentage" | "fixed",
              mv: string,
              ot: "percentage" | "fixed",
              ov: string,
            ) => {
              const add = (tp: "percentage" | "fixed", v: string) => {
                const n = Number(v);
                if (!Number.isFinite(n) || n <= 0) return 0;
                return tp === "percentage" ? (baseN * n) / 100 : n;
              };
              return Math.round((baseN + add(bt, bv) + add(mt, mv) + add(ot, ov)) * 100) / 100;
            };

            return (
              <LineItemsRow key={row.id}>
                <LineItemsCell className="font-medium text-slate-900 dark:text-slate-100">
                  <span className="block truncate">{label}</span>
                </LineItemsCell>
                <LineItemsCell align="right" className="whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                  {formatMoneyDisplay(baseN, loc)}
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                      <NumericInput
                        size="sm"
                        maxDecimals={2}
                        value={bVal}
                        disabled={saving}
                        aria-label="Benefit/hr"
                        placeholder="0"
                        onChange={(next) => {
                          setLabourEdits((prev) => ({ ...prev, [row.id]: { ...prev[row.id], benefitCost: next } }));
                          patchService(index, {
                            cost_price: baseN,
                            selling_price: recomputeClient(bType, next, mType, mVal, oType, oVal),
                          });
                        }}
                        className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                      />
                      <select
                        aria-label="Benefit type"
                        value={bType}
                        disabled={saving}
                        onChange={(e) => {
                          const nt = e.target.value === "fixed" ? "fixed" : "percentage";
                          setLabourEdits((prev) => ({ ...prev, [row.id]: { ...prev[row.id], benefitType: nt } }));
                          patchService(index, {
                            cost_price: baseN,
                            selling_price: recomputeClient(nt, bVal, mType, mVal, oType, oVal),
                          });
                        }}
                        className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="percentage">%</option>
                        <option value="fixed">$</option>
                      </select>
                    </div>
                  ) : (
                    <span className={readCell}>
                      {bVal ? (bType === "fixed" ? formatMoneyDisplay(Number(bVal), loc) : `${bVal}%`) : "—"}
                    </span>
                  )}
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                      <NumericInput
                        size="sm"
                        maxDecimals={2}
                        value={mVal}
                        disabled={saving}
                        aria-label="Margin/hr"
                        placeholder="0"
                        onChange={(next) => {
                          setLabourEdits((prev) => ({ ...prev, [row.id]: { ...prev[row.id], marginCost: next } }));
                          patchService(index, {
                            cost_price: baseN,
                            selling_price: recomputeClient(bType, bVal, mType, next, oType, oVal),
                          });
                        }}
                        className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                      />
                      <select
                        aria-label="Margin type"
                        value={mType}
                        disabled={saving}
                        onChange={(e) => {
                          const nt = e.target.value === "fixed" ? "fixed" : "percentage";
                          setLabourEdits((prev) => ({ ...prev, [row.id]: { ...prev[row.id], marginType: nt } }));
                          patchService(index, {
                            cost_price: baseN,
                            selling_price: recomputeClient(bType, bVal, nt, mVal, oType, oVal),
                          });
                        }}
                        className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="percentage">%</option>
                        <option value="fixed">$</option>
                      </select>
                    </div>
                  ) : (
                    <span className={readCell}>
                      {mVal ? (mType === "fixed" ? formatMoneyDisplay(Number(mVal), loc) : `${mVal}%`) : "—"}
                    </span>
                  )}
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <div className="flex h-8 items-stretch overflow-hidden rounded-md border border-slate-200 bg-white focus-within:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-950">
                      <NumericInput
                        size="sm"
                        maxDecimals={2}
                        value={oVal}
                        disabled={saving}
                        aria-label="Other/hr"
                        placeholder="0"
                        onChange={(next) => {
                          setLabourEdits((prev) => ({ ...prev, [row.id]: { ...prev[row.id], otherCost: next } }));
                          patchService(index, {
                            cost_price: baseN,
                            selling_price: recomputeClient(bType, bVal, mType, mVal, oType, next),
                          });
                        }}
                        className="!h-8 !min-h-0 w-full !rounded-none !border-0 bg-transparent !px-2 text-right !text-xs tabular-nums focus:!ring-0"
                      />
                      <select
                        aria-label="Other type"
                        value={oType}
                        disabled={saving}
                        onChange={(e) => {
                          const nt = e.target.value === "fixed" ? "fixed" : "percentage";
                          setLabourEdits((prev) => ({ ...prev, [row.id]: { ...prev[row.id], otherType: nt } }));
                          patchService(index, {
                            cost_price: baseN,
                            selling_price: recomputeClient(bType, bVal, mType, mVal, nt, oVal),
                          });
                        }}
                        className="h-full shrink-0 border-l border-slate-200 bg-slate-50 px-1.5 text-xs font-medium text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <option value="percentage">%</option>
                        <option value="fixed">$</option>
                      </select>
                    </div>
                  ) : (
                    <span className={readCell}>
                      {oVal ? (oType === "fixed" ? formatMoneyDisplay(Number(oVal), loc) : `${oVal}%`) : "—"}
                    </span>
                  )}
                </LineItemsCell>
                <LineItemsCell>
                  {editable ? (
                    <LineMoneyInput
                      value={row.selling_price}
                      disabled={saving}
                      ariaLabel="Client Charge/hr"
                      onCommit={(sell) => patchService(index, { selling_price: sell })}
                    />
                  ) : (
                    <span className={readCell}>{formatMoneyDisplay(row.selling_price, loc)}</span>
                  )}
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
