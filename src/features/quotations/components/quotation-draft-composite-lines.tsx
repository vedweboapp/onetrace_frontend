"use client";

import * as React from "react";
import { Copy } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { fetchTaxesPage } from "@/features/taxes/api/tax.api";
import type { Tax } from "@/features/taxes/types/tax.types";
import { CheckmarkSelect, type CheckmarkSelectOption } from "@/shared/ui";
import type { QuotationDraftLine } from "@/features/quotations/types/quotation-draft.types";
import { aggregateDraftCompositeLines } from "@/features/quotations/utils/quotation-draft-composite-aggregate.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { serviceLineSellPrice } from "@/features/quotations/utils/quotation-section-type.util";
import {
  LineItemsCard,
  LineItemsCell,
  LineItemsIconButton,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
  LineItemsTotalBar,
  MoneyInput,
  NumericInput,
  type LineItemsColumn,
} from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

function formatDecimal(value: number): string {
  if (!Number.isFinite(value) || value < 0) return "0";
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function clampMarkup(raw: number, floor: number): number {
  const n = Number.isFinite(raw) && raw >= 0 ? raw : 0;
  const f = Number.isFinite(floor) && floor >= 0 ? floor : 0;
  return n < f ? f : n;
}

function useCommitDraft(value: number) {
  const [draft, setDraft] = React.useState(formatDecimal(value));
  React.useEffect(() => {
    setDraft(formatDecimal(value));
  }, [value]);
  return [draft, setDraft] as const;
}

function commitNumber(
  draft: string,
  value: number,
  reset: (v: string) => void,
  onCommit: (next: number) => void,
  { allowZero = true }: { allowZero?: boolean } = {},
) {
  const parsed = Number.parseFloat(draft);
  if (!Number.isFinite(parsed) || parsed < 0 || (!allowZero && parsed <= 0)) {
    reset(formatDecimal(value));
    return;
  }
  const next = Math.round(parsed * 100) / 100;
  reset(formatDecimal(next));
  if (next !== value) onCommit(next);
}

/** Decimal input that commits on blur / Enter. Exported for the labour table. */
export function LineDecimalInput({
  value,
  disabled,
  ariaLabel,
  suffix,
  integer,
  allowZero = true,
  onCommit,
}: {
  value: number;
  disabled?: boolean;
  ariaLabel: string;
  suffix?: string;
  integer?: boolean;
  allowZero?: boolean;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useCommitDraft(value);
  return (
    <div className="relative">
      <NumericInput
        value={draft}
        disabled={disabled}
        aria-label={ariaLabel}
        integer={integer}
        maxDecimals={2}
        trimTrailingZeros
        size="sm"
        className={cn("w-full text-right", suffix && "pr-6")}
        onChange={setDraft}
        onBlur={() => commitNumber(draft, value, setDraft, onCommit, { allowZero })}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {suffix ? (
        <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-slate-400">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

/** Money input that commits on blur / Enter. Exported for the labour table. */
export function LineMoneyInput({
  value,
  disabled,
  ariaLabel,
  onCommit,
}: {
  value: number;
  disabled?: boolean;
  ariaLabel: string;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useCommitDraft(value);
  return (
    <MoneyInput
      value={draft}
      disabled={disabled}
      aria-label={ariaLabel}
      size="sm"
      className="w-full"
      min={0}
      step="0.01"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => commitNumber(draft, value, setDraft, onCommit)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
    />
  );
}

export type CompositeLineLabels = {
  duplicateLine: string;
  removeLine: string;
  rowActions: string;
  unitPrice: string;
  lineTotal: string;
  quantity?: string;
  time?: string;
  markup?: string;
  description?: string;
  costPrice?: string;
};

export type CompositeLinePricingPatch = {
  installation_hours?: number;
  cost_price?: number;
  markup_percentage?: number;
  selling_price?: number;
  discount?: number;
  discount_type?: "percentage" | "fixed";
  sales_tax_rate?: number;
};

type Props = {
  pins: QuotationDraftLine[];
  saving: boolean;
  locale: string;
  emptyHint?: string;
  hideWhenEmpty?: boolean;
  labels: CompositeLineLabels;
  /** When set, a totals bar is rendered inside the table card. */
  totalLabel?: string;
  onDuplicateLine?: (firstLineIndex: number) => void;
  onRemoveLines: (lineIndices: number[]) => void;
  onQuantityChange?: (lineIndices: number[], quantity: number) => void;
  onPricingChange?: (lineIndices: number[], patch: CompositeLinePricingPatch) => void;
  onCompositeClick?: (args: {
    compositeItemId: number;
    repeatCount: number;
    displayName: string;
    lineIndices: number[];
  }) => void;
  readOnly?: boolean;
};

export function QuotationDraftCompositeLines({
  pins,
  saving,
  locale,
  emptyHint,
  hideWhenEmpty,
  labels,
  totalLabel,
  onDuplicateLine,
  onRemoveLines,
  onQuantityChange,
  onPricingChange,
  onCompositeClick,
  readOnly = false,
}: Props) {
  const aggregated = React.useMemo(() => aggregateDraftCompositeLines(pins), [pins]);
  const qtyEditable = !readOnly && typeof onQuantityChange === "function";
  const pricingEditable = !readOnly && typeof onPricingChange === "function";
  const computeRowTotal = (
    unitPrice: number,
    qty: number,
    discount: number,
    discountType: "percentage" | "fixed",
    taxRate: number,
  ) => {
    const sub = unitPrice * qty;
    const discAmt = discountType === "fixed" ? discount : (sub * discount) / 100;
    const afterDisc = Math.max(0, sub - (Number.isFinite(discAmt) ? discAmt : 0));
    const taxAmt = Number.isFinite(taxRate) && taxRate > 0 ? (afterDisc * taxRate) / 100 : 0;
    return afterDisc + taxAmt;
  };

  const total = aggregated.reduce((acc, row) => {
    const firstLine = pins[row.lineIndices[0] ?? 0];
    return (
      acc +
      computeRowTotal(
        row.unitPrice,
        row.totalQty,
        firstLine?.discount ?? 0,
        firstLine?.discount_type ?? "percentage",
        firstLine?.sales_tax_rate ?? 0,
      )
    );
  }, 0);

  const router = useRouter();
  const [taxCodes, setTaxCodes] = React.useState<Tax[]>([]);
  React.useEffect(() => {
    let cancelled = false;
    fetchTaxesPage(1, 100, { is_active: true, dropdown: true })
      .then((res) => {
        if (!cancelled) setTaxCodes(res.items);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const salesTaxOptions = React.useMemo<CheckmarkSelectOption[]>(
    () =>
      taxCodes
        .filter((tc) => tc.tax_type === "sales" || tc.tax_type === "both")
        .map((tc) => ({
          value: String(tc.id),
          label: tc.code ? `${tc.code} — ${tc.name} (${tc.rate}%)` : `${tc.name} (${tc.rate}%)`,
        })),
    [taxCodes],
  );

  if (pins.length === 0) {
    if (hideWhenEmpty) return null;
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center dark:border-slate-600 dark:bg-slate-950/40">
        {emptyHint ? <p className="text-sm text-slate-500 dark:text-slate-400">{emptyHint}</p> : null}
      </div>
    );
  }

  const columns: LineItemsColumn[] = [
    { id: "desc", header: labels.description ?? "Name" },
    { id: "time", header: labels.time ?? "Time", width: "w-[5rem]", align: "right" },
    { id: "cost", header: "Unit Price", width: "w-[7rem]", align: "right" },
    { id: "markup", header: labels.markup ?? "Markup", width: "w-[5.5rem]", align: "right" },
    { id: "sell", header: "Selling Price", width: "w-[7rem]", align: "right" },
    { id: "qty", header: labels.quantity ?? "Qty", width: "w-[5rem]", align: "center" },
    { id: "discount", header: "Discount", width: "w-[8.5rem]", align: "right" },
    { id: "tax", header: "Sales Tax", width: "w-[13rem]", align: "left" },
    { id: "total", header: labels.lineTotal, width: "w-[7.5rem]", align: "right" },
  ];

  const readCell = "block text-right whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300";

  return (
    <LineItemsCard>
      <LineItemsTable
        columns={columns}
        removable={!readOnly}
        actionsWidth={onDuplicateLine ? "w-[4.5rem]" : "w-11"}
        minWidth="min-w-[78rem]"
      >
        {aggregated.map((row) => {
          const firstIndex = row.lineIndices[0] ?? 0;
          const firstLine = pins[firstIndex];
          const costPrice = row.costPrice;
          const markup = row.markupPercentage;
          const discountVal = firstLine?.discount ?? 0;
          const discountType: "percentage" | "fixed" = firstLine?.discount_type ?? "percentage";
          const salesTaxRate = firstLine?.sales_tax_rate ?? 0;
          const rowTotal = computeRowTotal(row.unitPrice, row.totalQty, discountVal, discountType, salesTaxRate);
          const markupFloor =
            typeof firstLine?.default_markup === "number" && Number.isFinite(firstLine.default_markup)
              ? Math.max(0, firstLine.default_markup)
              : 0;

          return (
            <LineItemsRow key={row.key}>
              <LineItemsCell className="font-medium text-slate-900 dark:text-slate-100">
                {row.compositeItemId && onCompositeClick ? (
                  <button
                    type="button"
                    className="block max-w-full truncate text-left text-blue-600 underline-offset-2 hover:underline"
                    onClick={() =>
                      onCompositeClick({
                        compositeItemId: row.compositeItemId as number,
                        repeatCount: row.repeatCount,
                        displayName: row.displayName,
                        lineIndices: row.lineIndices,
                      })
                    }
                  >
                    {row.displayName}
                  </button>
                ) : (
                  <span className="block truncate">{row.displayName}</span>
                )}
              </LineItemsCell>

              <LineItemsCell>
                {pricingEditable ? (
                  <LineDecimalInput
                    value={row.installationHours}
                    disabled={saving}
                    ariaLabel={labels.time ?? "Time"}
                    onCommit={(hours) => onPricingChange?.(row.lineIndices, { installation_hours: hours })}
                  />
                ) : (
                  <span className={readCell}>
                    {row.installationHours > 0 ? formatDecimal(row.installationHours) : "—"}
                  </span>
                )}
              </LineItemsCell>

              <LineItemsCell>
                <span className={readCell}>{costPrice > 0 ? formatMoneyDisplay(costPrice, locale) : "—"}</span>
              </LineItemsCell>

              <LineItemsCell>
                {pricingEditable ? (
                  <LineDecimalInput
                    value={markup}
                    disabled={saving}
                    ariaLabel={labels.markup ?? "Markup"}
                    suffix="%"
                    onCommit={(raw) => {
                      const nextMarkup = clampMarkup(raw, markupFloor);
                      onPricingChange?.(row.lineIndices, {
                        markup_percentage: nextMarkup,
                        selling_price: serviceLineSellPrice(costPrice, nextMarkup),
                      });
                    }}
                  />
                ) : (
                  <span className={readCell}>{markup > 0 ? `${formatDecimal(markup)}%` : "—"}</span>
                )}
              </LineItemsCell>

              <LineItemsCell>
                {pricingEditable ? (
                  <LineMoneyInput
                    value={row.unitPrice}
                    disabled={saving}
                    ariaLabel={labels.unitPrice}
                    onCommit={(sell) => onPricingChange?.(row.lineIndices, { selling_price: sell })}
                  />
                ) : (
                  <span className={readCell}>
                    {row.unitPrice > 0 ? formatMoneyDisplay(row.unitPrice, locale) : "—"}
                  </span>
                )}
              </LineItemsCell>

              <LineItemsCell align="center">
                {qtyEditable ? (
                  <LineDecimalInput
                    integer
                    allowZero={false}
                    value={row.totalQty}
                    disabled={saving}
                    ariaLabel={labels.quantity ?? "Qty"}
                    onCommit={(quantity) => onQuantityChange?.(row.lineIndices, quantity)}
                  />
                ) : (
                  <span className="tabular-nums text-slate-600 dark:text-slate-300">{formatDecimal(row.totalQty)}</span>
                )}
              </LineItemsCell>

              <LineItemsCell>
                {pricingEditable ? (
                  <div className="flex h-8 items-stretch">
                    <div className="min-w-0 flex-1 [&_input]:!h-8 [&_input]:!min-h-8 [&_input]:rounded-r-none [&_input]:!px-2 [&_input]:!text-xs">
                      <LineDecimalInput
                        value={discountVal}
                        disabled={saving}
                        ariaLabel="Discount"
                        onCommit={(discount) => onPricingChange?.(row.lineIndices, { discount })}
                      />
                    </div>
                    <select
                      aria-label="Discount type"
                      value={discountType}
                      disabled={saving}
                      onChange={(e) =>
                        onPricingChange?.(row.lineIndices, {
                          discount_type: e.target.value === "fixed" ? "fixed" : "percentage",
                        })
                      }
                      className="h-8 shrink-0 rounded-r-md border border-l-0 border-slate-200 bg-slate-50 px-2 text-xs font-medium text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <option value="percentage">%</option>
                      <option value="fixed">$</option>
                    </select>
                  </div>
                ) : (
                  <span className={readCell}>
                    {discountVal > 0
                      ? discountType === "fixed"
                        ? formatMoneyDisplay(discountVal, locale)
                        : `${formatDecimal(discountVal)}%`
                      : "—"}
                  </span>
                )}
              </LineItemsCell>

              <LineItemsCell>
                {pricingEditable ? (
                  <CheckmarkSelect
                    listLabel="Sales Tax"
                    buttonAriaLabel="Sales Tax"
                    options={salesTaxOptions}
                    value={
                      salesTaxRate > 0
                        ? (taxCodes.find(
                            (tc) =>
                              (tc.tax_type === "sales" || tc.tax_type === "both") &&
                              Math.abs(Number(tc.rate) - salesTaxRate) < 0.001,
                          )?.id != null
                            ? String(
                                taxCodes.find(
                                  (tc) =>
                                    (tc.tax_type === "sales" || tc.tax_type === "both") &&
                                    Math.abs(Number(tc.rate) - salesTaxRate) < 0.001,
                                )!.id,
                              )
                            : "")
                        : ""
                    }
                    onChange={(nextId) => {
                      if (!nextId) {
                        onPricingChange?.(row.lineIndices, { sales_tax_rate: 0 });
                        return;
                      }
                      const found = taxCodes.find((tc) => String(tc.id) === nextId);
                      const rateNum = found ? Number(found.rate) || 0 : 0;
                      onPricingChange?.(row.lineIndices, { sales_tax_rate: rateNum });
                    }}
                    emptyLabel="Select tax"
                    disabled={saving}
                    portaled
                    searchable
                    clearable
                    size="sm"
                    onAdd={() => router.push(routes.dashboard.settingsTaxes)}
                    addLabel="Add tax code"
                    addAriaLabel="Add tax code"
                    className="w-full"
                  />
                ) : (
                  <span className={readCell}>
                    {salesTaxRate > 0 ? `${formatDecimal(salesTaxRate)}%` : "—"}
                  </span>
                )}
              </LineItemsCell>

              <LineItemsCell align="right" className="whitespace-nowrap font-semibold tabular-nums text-slate-900 dark:text-slate-50">
                {formatMoneyDisplay(rowTotal, locale)}
              </LineItemsCell>

              {!readOnly ? (
                <LineItemsRemoveCell
                  label={labels.removeLine}
                  disabled={saving}
                  onRemove={() => onRemoveLines(row.lineIndices)}
                  before={
                    onDuplicateLine ? (
                      <LineItemsIconButton
                        label={labels.duplicateLine}
                        disabled={saving}
                        onClick={() => onDuplicateLine(firstIndex)}
                      >
                        <Copy className="size-3.5" aria-hidden />
                      </LineItemsIconButton>
                    ) : null
                  }
                />
              ) : null}
            </LineItemsRow>
          );
        })}
      </LineItemsTable>
      {totalLabel ? <LineItemsTotalBar label={totalLabel} amount={formatMoneyDisplay(total, locale)} /> : null}
    </LineItemsCard>
  );
}

/** Standalone totals bar (section / quote totals outside a table card). */
export function QuotationDraftPriceTotalBar({
  label,
  amount,
  locale,
  className,
}: {
  label: string;
  amount: number;
  locale: string;
  className?: string;
  /** @deprecated Ignored. */
  showMenuSpacer?: boolean;
  /** @deprecated Ignored. */
  showQtySpacer?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-6 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-950",
        className,
      )}
    >
      <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>
      <span className="min-w-[6rem] text-right text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50">
        {formatMoneyDisplay(amount, locale)}
      </span>
    </div>
  );
}
