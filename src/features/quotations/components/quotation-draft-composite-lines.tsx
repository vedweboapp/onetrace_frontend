"use client";

import * as React from "react";
import { Copy, Trash2 } from "lucide-react";
import type { QuotationDraftLine } from "@/features/quotations/types/quotation-draft.types";
import { aggregateDraftCompositeLines } from "@/features/quotations/utils/quotation-draft-composite-aggregate.util";
import { formatMoneyDisplay } from "@/features/quotations/utils/quotation-level-pricing.util";
import { DataTableRowActionsMenu, NumericInput } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

function formatCompositeQty(qty: number): string {
  if (!Number.isFinite(qty) || qty < 0) return "0";
  const rounded = Math.round(qty * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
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

export type CompositeLineLabels = {
  duplicateLine: string;
  removeLine: string;
  rowActions: string;
  unitPrice: string;
  lineTotal: string;
  quantity?: string;
};

const QTY_COL = "w-[5.5rem] shrink-0 sm:w-24";
const PRICE_COL = "w-[6.5rem] shrink-0 text-right tabular-nums sm:w-28";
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
  onCompositeClick,
  readOnly = false,
}: Props) {
  const aggregated = React.useMemo(() => aggregateDraftCompositeLines(pins), [pins]);
  const showMenu = !readOnly;
  const qtyEditable = !readOnly && typeof onQuantityChange === "function";

  if (pins.length === 0) {
    if (hideWhenEmpty) return null;
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-6 text-center dark:border-slate-600 dark:bg-slate-950/40">
        {emptyHint ? <p className="text-sm text-slate-500 dark:text-slate-400">{emptyHint}</p> : null}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-950/40">
      <div className="flex items-center gap-3 border-b border-slate-200 bg-slate-50/90 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900/60">
        <div className="min-w-0 flex-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {labels.quantity ? "" : null}
        </div>
        <div
          className={cn(
            QTY_COL,
            "text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400",
          )}
        >
          {labels.quantity ?? "Qty"}
        </div>
        <div
          className={cn(
            PRICE_COL,
            "text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400",
          )}
        >
          {labels.unitPrice}
        </div>
        <div
          className={cn(
            PRICE_COL,
            "text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400",
          )}
        >
          {labels.lineTotal}
        </div>
        {showMenu ? <div className={MENU_COL} aria-hidden /> : null}
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {aggregated.map((row) => {
          const firstIndex = row.lineIndices[0] ?? 0;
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
              className="flex items-center gap-3 bg-white px-3 py-2.5 dark:bg-slate-950/30 sm:py-2.5"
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
                className={cn(PRICE_COL, "text-xs text-slate-500 dark:text-slate-400")}
                title={labels.unitPrice}
              >
                {row.unitPrice > 0 ? formatMoneyDisplay(row.unitPrice, locale) : "—"}
              </div>
              <div
                className={cn(PRICE_COL, "text-sm font-semibold text-[color:var(--dash-accent)]")}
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
  );
}

/** Shared footer bar so materials / labour / section totals line up with price columns. */
export function QuotationDraftPriceTotalBar({
  label,
  amount,
  locale,
  className,
  showMenuSpacer = true,
  showQtySpacer = false,
}: {
  label: string;
  amount: number;
  locale: string;
  className?: string;
  showMenuSpacer?: boolean;
  showQtySpacer?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 dark:border-slate-700 dark:bg-slate-900",
        className,
      )}
    >
      <div className="min-w-0 flex-1 text-right text-sm font-semibold text-slate-900 dark:text-slate-100">
        {label}
      </div>
      {showQtySpacer ? (
        <>
          <div className={QTY_COL} aria-hidden />
          <div className={PRICE_COL} aria-hidden />
        </>
      ) : null}
      <div className={cn(PRICE_COL, "text-base font-semibold text-slate-900 dark:text-slate-50")}>
        {formatMoneyDisplay(amount, locale)}
      </div>
      {showMenuSpacer ? <div className={MENU_COL} aria-hidden /> : null}
    </div>
  );
}
