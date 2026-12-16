"use client";

import * as React from "react";
import { Copy, Trash2 } from "lucide-react";
import type { QuotationDraftLine } from "@/features/quotations/types/quotation-draft.types";
import { aggregateDraftCompositeLines } from "@/features/quotations/utils/quotation-draft-composite-aggregate.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { serviceLineSellPrice } from "@/features/quotations/utils/quotation-section-type.util";
import { DataTableRowActionsMenu, MoneyInput, NumericInput } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

function formatCompositeQty(qty: number): string {
  if (!Number.isFinite(qty) || qty < 0) return "0";
  const rounded = Math.round(qty * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function formatDecimal(value: number, emptyZero = false): string {
  if (!Number.isFinite(value) || value < 0) return emptyZero ? "0" : "0";
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
}

function clampMarkup(raw: number, floor: number): number {
  const n = Number.isFinite(raw) && raw >= 0 ? raw : 0;
  const f = Number.isFinite(floor) && floor >= 0 ? floor : 0;
  return n < f ? f : n;
}

function EditableQtyCell({
  value,
  disabled,
  ariaLabel,
  onCommit,
}: {
  value: number;
  disabled?: boolean;
  ariaLabel: string;
  onCommit: (quantity: number) => void;
}) {
  const [draft, setDraft] = React.useState(formatCompositeQty(value));

  React.useEffect(() => {
    setDraft(formatCompositeQty(value));
  }, [value]);

  function commit() {
    const parsed = Number.parseFloat(draft);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDraft(formatCompositeQty(value));
      return;
    }
    const next = Math.round(parsed * 100) / 100;
    setDraft(formatCompositeQty(next));
    if (next !== value) onCommit(next);
  }

  return (
    <NumericInput
      integer
      value={draft}
      disabled={disabled}
      aria-label={ariaLabel}
      className="w-full text-center"
      size="sm"
      onChange={setDraft}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function EditableDecimalCell({
  value,
  disabled,
  ariaLabel,
  suffix,
  allowZero = true,
  onCommit,
}: {
  value: number;
  disabled?: boolean;
  ariaLabel: string;
  suffix?: string;
  allowZero?: boolean;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = React.useState(formatDecimal(value));

  React.useEffect(() => {
    setDraft(formatDecimal(value));
  }, [value]);

  function commit() {
    const parsed = Number.parseFloat(draft);
    if (!Number.isFinite(parsed) || parsed < 0 || (!allowZero && parsed <= 0)) {
      setDraft(formatDecimal(value));
      return;
    }
    const next = Math.round(parsed * 100) / 100;
    setDraft(formatDecimal(next));
    if (next !== value) onCommit(next);
  }

  return (
    <div className="flex items-center gap-0.5">
      <NumericInput
        value={draft}
        disabled={disabled}
        aria-label={ariaLabel}
        maxDecimals={2}
        trimTrailingZeros
        className="w-full text-right"
        size="sm"
        onChange={setDraft}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {suffix ? (
        <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">{suffix}</span>
      ) : null}
    </div>
  );
}

function EditableMoneyCell({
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
  const [draft, setDraft] = React.useState(formatDecimal(value));

  React.useEffect(() => {
    setDraft(formatDecimal(value));
  }, [value]);

  function commit() {
    const parsed = Number.parseFloat(draft);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setDraft(formatDecimal(value));
      return;
    }
    const next = Math.round(parsed * 100) / 100;
    setDraft(formatDecimal(next));
    if (next !== value) onCommit(next);
  }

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
      onBlur={commit}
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
};

const TIME_COL = "w-[4.75rem] shrink-0 sm:w-[5.5rem]";
const MARKUP_COL = "w-[5.25rem] shrink-0 sm:w-24";
const QTY_COL = "w-[5.5rem] shrink-0 sm:w-24";
const PRICE_COL = "w-[6.75rem] shrink-0 sm:w-[7.25rem]";
const MENU_COL = "w-8 shrink-0";

type Props = {
  pins: QuotationDraftLine[];
  saving: boolean;
  locale: string;
  emptyHint?: string;
  hideWhenEmpty?: boolean;
  labels: CompositeLineLabels;
  onDuplicateLine: (firstLineIndex: number) => void;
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
  onDuplicateLine,
  onRemoveLines,
  onQuantityChange,
  onPricingChange,
  onCompositeClick,
  readOnly = false,
}: Props) {
  const aggregated = React.useMemo(() => aggregateDraftCompositeLines(pins), [pins]);
  const showMenu = !readOnly;
  const qtyEditable = !readOnly && typeof onQuantityChange === "function";
  const pricingEditable = !readOnly && typeof onPricingChange === "function";

  if (pins.length === 0) {
    if (hideWhenEmpty) return null;
    return (
      <div className="rounded-none border border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center dark:border-slate-600 dark:bg-slate-950/40">
        {emptyHint ? <p className="text-sm text-slate-500 dark:text-slate-400">{emptyHint}</p> : null}
      </div>
    );
  }

  const headerCell =
    "text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

  return (
    <div className="overflow-x-auto overflow-y-hidden rounded-none border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950/40">
      <div className="min-w-[44rem]">
        <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2 dark:border-slate-700 dark:bg-slate-900/80 sm:gap-3">
          <div className={cn("min-w-0 flex-1", headerCell)}>{labels.description ?? ""}</div>
          <div className={cn(TIME_COL, headerCell)}>{labels.time ?? "Time"}</div>
          <div className={cn(PRICE_COL, headerCell)}>{labels.costPrice ?? "Price"}</div>
          <div className={cn(MARKUP_COL, headerCell)}>{labels.markup ?? "Markup"}</div>
          <div className={cn(PRICE_COL, headerCell)}>{labels.unitPrice}</div>
          <div className={cn(QTY_COL, "text-center", headerCell)}>{labels.quantity ?? "Qty"}</div>
          <div className={cn(PRICE_COL, "text-right", headerCell)}>{labels.lineTotal}</div>
          {showMenu ? <div className={MENU_COL} aria-hidden /> : null}
        </div>
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {aggregated.map((row) => {
            const firstIndex = row.lineIndices[0] ?? 0;
            const firstLine = pins[firstIndex];
            const costPrice = row.costPrice;
            const markup = row.markupPercentage;
            const markupFloor =
              typeof firstLine?.default_markup === "number" && Number.isFinite(firstLine.default_markup)
                ? Math.max(0, firstLine.default_markup)
                : 0;
            const menuItems = showMenu
              ? [
                  {
                    id: "dup-line",
                    label: labels.duplicateLine,
                    icon: Copy,
                    onSelect: () => onDuplicateLine(firstIndex),
                  },
                  {
                    id: "del-line",
                    label: labels.removeLine,
                    icon: Trash2,
                    tone: "danger" as const,
                    onSelect: () => onRemoveLines(row.lineIndices),
                  },
                ]
              : [];

            return (
              <li
                key={row.key}
                className="flex items-center gap-2 bg-white px-3 py-2 dark:bg-slate-950/30 sm:gap-3 sm:py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
                    {row.compositeItemId ? (
                      <button
                        type="button"
                        className="truncate text-left text-blue-600 underline-offset-2 hover:underline"
                        onClick={() =>
                          onCompositeClick?.({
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
                      <span>{row.displayName}</span>
                    )}
                  </p>
                </div>

                <div className={TIME_COL} title={labels.time}>
                  {pricingEditable ? (
                    <EditableDecimalCell
                      value={row.installationHours}
                      disabled={saving}
                      ariaLabel={labels.time ?? "Time"}
                      onCommit={(hours) =>
                        onPricingChange?.(row.lineIndices, { installation_hours: hours })
                      }
                    />
                  ) : (
                    <span className="block text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {row.installationHours > 0 ? formatDecimal(row.installationHours) : "—"}
                    </span>
                  )}
                </div>

                <div className={PRICE_COL} title={labels.costPrice}>
                  {pricingEditable ? (
                    <EditableMoneyCell
                      value={costPrice}
                      disabled={saving}
                      ariaLabel={labels.costPrice ?? "Price"}
                      onCommit={(cost) =>
                        onPricingChange?.(row.lineIndices, {
                          cost_price: cost,
                          selling_price: serviceLineSellPrice(cost, markup),
                        })
                      }
                    />
                  ) : (
                    <span className="block text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {costPrice > 0 ? formatMoneyDisplay(costPrice, locale) : "—"}
                    </span>
                  )}
                </div>

                <div className={MARKUP_COL} title={labels.markup}>
                  {pricingEditable ? (
                    <EditableDecimalCell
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
                    <span className="block text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {markup > 0 ? `${formatDecimal(markup)}%` : "—"}
                    </span>
                  )}
                </div>

                <div className={PRICE_COL} title={labels.unitPrice}>
                  {pricingEditable ? (
                    <EditableMoneyCell
                      value={row.unitPrice}
                      disabled={saving}
                      ariaLabel={labels.unitPrice}
                      onCommit={(sell) =>
                        onPricingChange?.(row.lineIndices, { selling_price: sell })
                      }
                    />
                  ) : (
                    <span className="block text-right text-xs tabular-nums text-slate-600 dark:text-slate-300">
                      {row.unitPrice > 0 ? formatMoneyDisplay(row.unitPrice, locale) : "—"}
                    </span>
                  )}
                </div>

                <div className={cn(QTY_COL, "flex justify-center")}>
                  {qtyEditable ? (
                    <EditableQtyCell
                      value={row.totalQty}
                      disabled={saving}
                      ariaLabel={labels.quantity ?? "Qty"}
                      onCommit={(quantity) => onQuantityChange?.(row.lineIndices, quantity)}
                    />
                  ) : (
                    <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">
                      {formatCompositeQty(row.totalQty)}
                    </span>
                  )}
                </div>

                <div
                  className={cn(PRICE_COL, "text-right text-sm font-semibold text-[color:var(--dash-accent)]")}
                  title={labels.lineTotal}
                >
                  {formatMoneyDisplay(row.lineTotal, locale)}
                </div>

                {showMenu ? (
                  <div data-draft-row-actions className={cn(MENU_COL, "flex justify-end")}>
                    {menuItems.length > 0 ? (
                      <DataTableRowActionsMenu
                        className="shrink-0"
                        menuAriaLabel={labels.rowActions}
                        items={menuItems}
                      />
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** Shared footer bar — label sits next to amount (no wide flex gap). */
export function QuotationDraftPriceTotalBar({
  label,
  amount,
  locale,
  className,
  showMenuSpacer = true,
}: {
  label: string;
  amount: number;
  locale: string;
  className?: string;
  showMenuSpacer?: boolean;
  /** @deprecated Ignored — totals use a compact end-aligned layout. */
  showQtySpacer?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-3 rounded-none border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900",
        className,
      )}
    >
      <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</div>
      <div className="min-w-[6.5rem] text-right text-base font-semibold tabular-nums text-slate-900 dark:text-slate-50 sm:min-w-[7rem]">
        {formatMoneyDisplay(amount, locale)}
      </div>
      {showMenuSpacer ? <div className={MENU_COL} aria-hidden /> : null}
    </div>
  );
}
