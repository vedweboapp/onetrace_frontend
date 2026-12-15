"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { fetchCompositeItemsPage } from "@/features/composite-items/api/composite-item.api";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { InstallationTypeChip } from "@/features/installation-types/components/installation-type-chip";
import { catalogSellingPriceNumber } from "@/features/items/utils/item-selling-price.util";
import { resolveInstallationTypeChipData } from "@/features/items/utils/item-installation-type.util";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { useOrgNumber } from "@/shared/number/use-org-number";
import { DataTableRowActionsMenu, ListPageSearchField } from "@/shared/ui";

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
  "flex h-[min(32rem,60vh)] min-h-[14rem] flex-col overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700";

function installationTypeCell(row: CompositeItem) {
  const chip = resolveInstallationTypeChipData(row.installation_type);
  if (!chip) return <span className="text-sm text-slate-500">—</span>;
  return <InstallationTypeChip row={chip} />;
}

export function QuotationSectionPrebuildBrowser({ readOnly = false, onAdd }: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const tPre = useTranslations("Dashboard.compositeItems");
  const tList = useTranslations("Dashboard.list");
  const dateFmt = useDashboardDateFormat();
  const { formatMoneyValue: moneyDisplay } = useOrgCurrency();
  const { formatQuantity } = useOrgNumber();

  const [rows, setRows] = React.useState<CompositeItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [search, setSearch] = React.useState("");

  // Same list API as Materials → Prebuilds (full rows, not dropdown).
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
      c.actions("actions", tList("openRowActions"), (r) => (
        <DataTableRowActionsMenu
          menuAriaLabel={tList("openRowActions")}
          items={[
            {
              id: "add",
              label: t("partsLabourAddItem"),
              icon: Plus,
              onSelect: () => {
                if (readOnly) return;
                onAdd({
                  itemId: r.id,
                  name: r.name?.trim() || `#${r.id}`,
                  unitPrice: catalogSellingPriceNumber(r),
                  quantity: 1,
                });
              },
            },
          ]}
        />
      )),
    ];
  }, [t, tPre, tList, dateFmt, moneyDisplay, formatQuantity, readOnly, onAdd]);

  return (
    <div className="space-y-3">
      <ListPageSearchField
        value={search}
        onCommit={(next) => {
          setSearch(next);
          void load(next);
        }}
        className="min-w-[12rem] sm:max-w-sm"
      />

      <div className={TABLE_FRAME}>
        {loading ? (
          <div className="space-y-2 p-4">
            <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : rows.length === 0 ? (
          <p className="p-4 text-sm text-slate-500 dark:text-slate-400">{t("partsLabourPrebuildEmpty")}</p>
        ) : (
          <EntityDataTable columns={tableColumns} rows={rows} fillHeight hideTextModeToggle />
        )}
      </div>
    </div>
  );
}
