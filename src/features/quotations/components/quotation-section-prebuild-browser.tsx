"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { fetchCompositeItemsPage } from "@/features/composite-items/api/composite-item.api";
import { CompositeItemFormModal } from "@/features/composite-items/components/composite-item-form-modal";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { InstallationTypeChip } from "@/features/installation-types/components/installation-type-chip";
import { catalogSellingPriceNumber } from "@/features/items/utils/item-selling-price.util";
import { resolveInstallationTypeChipData } from "@/features/items/utils/item-installation-type.util";
import { QuotationAddQuantityModal } from "@/features/quotations/components/quotation-add-quantity-modal";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { useOrgNumber } from "@/shared/number/use-org-number";
import { AddButton, AppButton, ListPageSearchField } from "@/shared/ui";

export type PrebuildAddPayload = {
  itemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
};

type Props = {
  readOnly?: boolean;
  onAdd: (payload: PrebuildAddPayload) => void;
};

const TABLE_FRAME =
  "flex h-[min(36rem,62vh)] min-h-[16rem] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-950/40";

type PendingAdd = {
  itemId: number;
  name: string;
  unitPrice: number;
};

function installationTypeCell(row: CompositeItem) {
  const chip = resolveInstallationTypeChipData(row.installation_type);
  if (!chip) return <span className="text-sm text-slate-500">—</span>;
  return <InstallationTypeChip row={chip} />;
}

export function QuotationSectionPrebuildBrowser({ readOnly = false, onAdd }: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const tPre = useTranslations("Dashboard.compositeItems");
  const dateFmt = useDashboardDateFormat();
  const { formatMoneyValue: moneyDisplay } = useOrgCurrency();
  const { formatQuantity } = useOrgNumber();

  const [rows, setRows] = React.useState<CompositeItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [pendingAdd, setPendingAdd] = React.useState<PendingAdd | null>(null);

  const load = React.useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const { items } = await fetchCompositeItemsPage(1, 50, {
        search: q?.trim() || undefined,
      });
      setRows(items.filter((r) => r.is_composite === true));
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const tableColumns = React.useMemo(() => {
    const c = entityCol<CompositeItem>();
    return [
      c.primary("name", tPre("table.name"), (r) => r.name),
      c.custom("installationType", tPre("table.installationType"), (r) => installationTypeCell(r)),
      c.mono("sku", tPre("modal.sku"), (r) => r.sku || "—", {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("qty", tPre("modal.quantity"), (r) => formatQuantity(r.quantity), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("cost", tPre("modal.costPrice"), (r) => moneyDisplay(r.cost_price), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("sell", tPre("modal.sellingPrice"), (r) => moneyDisplay(r.selling_price), {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.tabular("components", tPre("table.componentCount"), (r) => r.components?.length ?? 0, {
        cellClassName: "text-slate-600 dark:text-slate-400",
      }),
      c.date("created", tPre("table.created"), (r) => r.created_at, dateFmt, {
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
                  setPendingAdd({
                    itemId: r.id,
                    name: r.name?.trim() || `#${r.id}`,
                    unitPrice: catalogSellingPriceNumber(r),
                  });
                }}
              >
                {t("partsLabourAddItem")}
              </AppButton>
            )),
          ]),
    ];
  }, [t, tPre, dateFmt, moneyDisplay, formatQuantity, readOnly]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <ListPageSearchField
          value={search}
          onCommit={(next) => {
            setSearch(next);
            void load(next);
          }}
          className="min-w-[12rem] flex-1 sm:max-w-sm"
        />
        {!readOnly ? (
          <AddButton type="button" onClick={() => setCreateOpen(true)}>
            {t("partsLabourCreatePrebuild")}
          </AddButton>
        ) : null}
      </div>

      <div className={TABLE_FRAME}>
        {loading ? (
          <div className="space-y-2 p-4">
            <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {t("partsLabourPrebuildEmpty")}
            </p>
            {!readOnly ? (
              <AppButton type="button" variant="secondary" size="sm" onClick={() => setCreateOpen(true)}>
                {t("partsLabourCreatePrebuild")}
              </AppButton>
            ) : null}
          </div>
        ) : (
          <EntityDataTable columns={tableColumns} rows={rows} fillHeight hideTextModeToggle />
        )}
      </div>

      <CompositeItemFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        mode="create"
        item={null}
        navigateAfterSave={false}
        onSaved={() => void load(search)}
      />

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
          });
          setPendingAdd(null);
        }}
      />
    </div>
  );
}
