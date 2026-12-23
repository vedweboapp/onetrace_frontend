"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { CompositeItemsPanel } from "@/features/composite-items/components/composite-items-panel";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { GroupDetailScreen } from "@/features/groups/components/group-detail-screen";
import { GroupsPanel } from "@/features/groups/components/groups-panel";
import type { GroupLinkedItemAddPayload } from "@/features/groups/components/group-detail-body";
import type {
  QuotationDraftLine,
  QuotationDraftServiceLine,
} from "@/features/quotations/types/quotation-draft.types";
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";
import {
  QuotationDraftCompositeLines,
  type CompositeLineLabels,
  type CompositeLinePricingPatch,
} from "@/features/quotations/components/quotation-draft-composite-lines";
import { QuotationDraftSectionServices, serviceFromItem } from "@/features/quotations/components/quotation-draft-section-services";
import { toastSuccess } from "@/shared/feedback/app-toast";
import { QuotationSectionItemsTab } from "@/features/quotations/components/quotation-section-items-tab";
import type { Item } from "@/features/items/types/item.types";
import { fetchItem } from "@/features/items/api/item.api";
import { resolveItemType } from "@/features/items/utils/item-type.util";
import { fetchTaxesPage } from "@/features/taxes/api/tax.api";
import type { Tax } from "@/features/taxes/types/tax.types";
import { QuotationAddPartSearch } from "@/features/quotations/components/quotation-add-part-search";
import { QuotationBillableSummary } from "@/features/quotations/components/quotation-section-pricing-summary";
import { newQuotationDraftId } from "@/features/quotations/utils/quotation-draft-id.util";
import { routes } from "@/shared/config/routes";
import { AppTabs } from "@/shared/ui";

export type PartsLabourTab = "billable" | "prebuild" | "catalogue" | "items";

const PL_TAB_QUERY = "pl_tab";

function parsePartsLabourTab(raw: string | null | undefined): PartsLabourTab {
  if (raw === "prebuild" || raw === "catalogue" || raw === "items" || raw === "billable") {
    return raw;
  }
  return "billable";
}

type Props = {
  pins: QuotationDraftLine[];
  services: QuotationDraftServiceLine[];
  readOnly?: boolean;
  onPinsChange: (next: QuotationDraftLine[]) => void;
  onServicesChange: (next: QuotationDraftServiceLine[]) => void;
  getFormDraft?: () => unknown;
  restoreFormDraft?: (draft: unknown) => void;
  sectionForTotal: {
    services?: QuotationDraftServiceLine[];
    section_pins?: QuotationDraftLine[];
    plots: Array<{ pins: QuotationDraftLine[] }>;
  };
};

type PartAdd = {
  itemId: number;
  name: string;
  unitPrice: number;
  costPrice?: number;
  markupPercentage?: number;
  defaultMarkup?: number;
  installationHours?: number;
  isComposite?: boolean;
  isService?: boolean;
  item?: Item;
  salesTaxId?: number | null;
  salesTaxRate?: number;
  groupId?: number | null;
  groupName?: string | null;
};

function lineFromAdd(payload: {
  itemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  costPrice?: number;
  markupPercentage?: number;
  defaultMarkup?: number;
  installationHours?: number;
  isComposite?: boolean;
  salesTaxRate?: number;
  groupId?: number | null;
  groupName?: string | null;
}): QuotationDraftLine {
  const markup =
    typeof payload.markupPercentage === "number" && Number.isFinite(payload.markupPercentage)
      ? Math.max(0, payload.markupPercentage)
      : 0;
  const defaultMarkup =
    typeof payload.defaultMarkup === "number" && Number.isFinite(payload.defaultMarkup)
      ? Math.max(0, payload.defaultMarkup)
      : markup;
  const cost =
    typeof payload.costPrice === "number" && Number.isFinite(payload.costPrice)
      ? Math.max(0, payload.costPrice)
      : 0;
  const hours =
    typeof payload.installationHours === "number" && Number.isFinite(payload.installationHours)
      ? Math.max(0, payload.installationHours)
      : 0;

  return {
    id: newQuotationDraftId("line"),
    pin_id: null,
    composite_item_id: payload.itemId,
    name: payload.name,
    quantity: payload.quantity > 0 ? payload.quantity : 1,
    selling_price: payload.unitPrice >= 0 ? payload.unitPrice : 0,
    cost_price: cost,
    markup_percentage: markup,
    default_markup: defaultMarkup,
    installation_hours: hours,
    is_composite: Boolean(payload.isComposite),
    sales_tax_rate:
      typeof payload.salesTaxRate === "number" && Number.isFinite(payload.salesTaxRate)
        ? Math.max(0, payload.salesTaxRate)
        : 0,
    group_id: payload.groupId ?? null,
    group_name: payload.groupName ?? null,
    pin_count: 1,
  };
}

export function QuotationSectionPartsLabourPanel({
  pins,
  services,
  readOnly = false,
  onPinsChange,
  onServicesChange,
  getFormDraft,
  restoreFormDraft,
  sectionForTotal,
}: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabFromUrl = parsePartsLabourTab(searchParams.get(PL_TAB_QUERY));
  const [tab, setTab] = React.useState<PartsLabourTab>(tabFromUrl);
  const [catalogueGroupId, setCatalogueGroupId] = React.useState<number | null>(null);
  const pinsRef = React.useRef(pins);
  pinsRef.current = pins;
  const onPinsChangeRef = React.useRef(onPinsChange);
  onPinsChangeRef.current = onPinsChange;
  const servicesRef = React.useRef(services);
  servicesRef.current = services;
  const onServicesChangeRef = React.useRef(onServicesChange);
  onServicesChangeRef.current = onServicesChange;
  const taxCodesRef = React.useRef<Tax[]>([]);

  React.useEffect(() => {
    let cancelled = false;
    fetchTaxesPage(1, 200, { is_active: true })
      .then((res) => {
        if (!cancelled) taxCodesRef.current = res.items;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    setTab(tabFromUrl);
    if (tabFromUrl !== "catalogue") setCatalogueGroupId(null);
  }, [tabFromUrl]);

  const returnHref = React.useMemo(() => {
    const qs = searchParams.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  const setPartsLabourTab = React.useCallback(
    (next: PartsLabourTab) => {
      setTab(next);
      if (next !== "catalogue") setCatalogueGroupId(null);
      const params = new URLSearchParams(searchParams.toString());
      if (next === "billable") params.delete(PL_TAB_QUERY);
      else params.set(PL_TAB_QUERY, next);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const labels = React.useMemo<CompositeLineLabels>(
    () => ({
      duplicateLine: t("duplicateLine"),
      removeLine: t("removeLine"),
      rowActions: t("rowActions"),
      description: t("partsLabourColDescription"),
      time: t("partsLabourColTime"),
      costPrice: t("partsLabourColCostPrice"),
      markup: t("partsLabourColMarkup"),
      unitPrice: t("partsLabourColSellPrice"),
      lineTotal: t("lineTotal"),
      quantity: t("qty"),
    }),
    [t],
  );

  const addParts = React.useCallback(
    (payloads: Array<PartAdd & { quantity?: number }>) => {
      if (payloads.length === 0) return;
      const servicePayloads: Array<PartAdd & { quantity?: number }> = [];
      const partPayloads: Array<PartAdd & { quantity?: number }> = [];
      for (const payload of payloads) {
        const isSvc =
          Boolean(payload.isService) ||
          (payload.item != null && resolveItemType(payload.item.item_type) === "service");
        if (isSvc) servicePayloads.push(payload);
        else partPayloads.push(payload);
      }

      if (servicePayloads.length > 0) {
        const addedServices: QuotationDraftServiceLine[] = servicePayloads.map((payload) => {
          if (payload.item) return serviceFromItem(payload.item);
          return {
            id: newQuotationDraftId("svc"),
            item_id: payload.itemId,
            item_name: payload.name,
            cost_price: payload.costPrice ?? 0,
            markup_percentage: payload.markupPercentage ?? 0,
            default_markup: payload.defaultMarkup ?? 0,
            selling_price: payload.unitPrice ?? 0,
            time_hours: payload.installationHours && payload.installationHours > 0 ? payload.installationHours : 1,
          };
        });
        onServicesChangeRef.current([...servicesRef.current, ...addedServices]);
      }

      if (partPayloads.length > 0) {
        let next = [...pinsRef.current];
        for (const payload of partPayloads) {
          const qty = payload.quantity && payload.quantity > 0 ? payload.quantity : 1;
          const existing = next.findIndex(
            (line) => line.composite_item_id === payload.itemId && (line.pin_count ?? 1) <= 1,
          );
          if (existing >= 0) {
            next = next.map((line, i) =>
              i === existing ? { ...line, quantity: (Number(line.quantity) || 0) + qty } : line,
            );
          } else {
            let salesTaxRate = payload.salesTaxRate ?? 0;
            const rawItemTax = payload.item?.sales_tax_code;
            const itemTaxId =
              rawItemTax == null ? null : typeof rawItemTax === "number" ? rawItemTax : rawItemTax.id ?? null;
            if (salesTaxRate <= 0 && rawItemTax && typeof rawItemTax === "object" && rawItemTax.rate != null) {
              salesTaxRate = Number(rawItemTax.rate) || 0;
            }
            const taxId = payload.salesTaxId ?? itemTaxId;
            if (salesTaxRate <= 0 && taxId != null) {
              const foundTax = taxCodesRef.current.find((tc) => tc.id === taxId);
              if (foundTax) salesTaxRate = Number(foundTax.rate) || 0;
            }
            const newLine = lineFromAdd({ ...payload, quantity: qty, salesTaxRate });
            next = [...next, newLine];
            if (salesTaxRate <= 0 && !payload.isComposite && payload.itemId > 0) {
              const lineId = newLine.id;
              const targetItemId = payload.itemId;
              void fetchItem(targetItemId)
                .then((full) => {
                  const rawTax = full.sales_tax_code;
                  if (rawTax == null) return;
                  let rate = 0;
                  if (typeof rawTax === "object" && rawTax.rate != null) {
                    rate = Number(rawTax.rate) || 0;
                  } else {
                    const tid = typeof rawTax === "number" ? rawTax : rawTax.id;
                    const found = taxCodesRef.current.find((tc) => tc.id === tid);
                    if (found) rate = Number(found.rate) || 0;
                  }
                  if (rate <= 0) return;
                  onPinsChangeRef.current(
                    pinsRef.current.map((l) =>
                      l.id === lineId && (l.sales_tax_rate ?? 0) <= 0 ? { ...l, sales_tax_rate: rate } : l,
                    ),
                  );
                })
                .catch(() => {});
            }
          }
        }
        onPinsChangeRef.current(next);
      }

      if (payloads.length === 1) {
        toastSuccess(t("partsLabourAddedToast", { name: payloads[0].name }));
      } else {
        toastSuccess(t("partsLabourAddedManyToast", { count: payloads.length }));
      }
    },
    [t],
  );

  const addPart = React.useCallback(
    (payload: PartAdd & { quantity?: number }) => addParts([payload]),
    [addParts],
  );

  function handleQuantityChange(lineIndices: number[], quantity: number) {
    const qty = quantity > 0 ? quantity : 1;
    const current = pinsRef.current;
    const first = lineIndices[0];
    if (first == null || !current[first]) return;

    const drop = new Set(lineIndices.slice(1));
    const next = current
      .map((line, index) => {
        if (index === first) return { ...line, quantity: qty };
        return line;
      })
      .filter((_, index) => !drop.has(index));

    onPinsChange(next);
  }

  function handlePricingChange(lineIndices: number[], patch: CompositeLinePricingPatch) {
    const touch = new Set(lineIndices);
    onPinsChange(
      pinsRef.current.map((line, index) => (touch.has(index) ? { ...line, ...patch } : line)),
    );
  }

  function voidPrebuildAdd(row: CompositeItem) {
    if (readOnly) return;
    const pricing = quotationDraftLineCatalogPricing(row);
    addPart({
      itemId: row.id,
      name: row.name?.trim() || `#${row.id}`,
      unitPrice: pricing.sellingPrice,
      costPrice: pricing.costPrice,
      markupPercentage: pricing.markupPercentage,
      defaultMarkup: pricing.defaultMarkup,
      installationHours: pricing.installationHours,
      isComposite: true,
    });
  }

  function voidCatalogueAdd(payload: GroupLinkedItemAddPayload) {
    if (readOnly) return;
    addPart({
      itemId: payload.itemId,
      name: payload.name,
      unitPrice: payload.unitPrice,
      costPrice: payload.costPrice,
      markupPercentage: payload.markupPercentage,
      defaultMarkup: payload.defaultMarkup,
      installationHours: payload.installationHours,
      isComposite: payload.isComposite,
      groupId: payload.groupId,
      groupName: payload.groupName,
    });
  }

  function voidItemAdd(row: Item) {
    if (readOnly) return;
    const pricing = quotationDraftLineCatalogPricing(row);
    addPart({
      itemId: row.id,
      name: row.name?.trim() || `#${row.id}`,
      unitPrice: pricing.sellingPrice,
      costPrice: pricing.costPrice,
      markupPercentage: pricing.markupPercentage,
      defaultMarkup: pricing.defaultMarkup,
      installationHours: pricing.installationHours,
      isComposite: false,
    });
  }

  function voidPrebuildAddMany(rows: CompositeItem[]) {
    if (readOnly || rows.length === 0) return;
    addParts(
      rows.map((row) => {
        const pricing = quotationDraftLineCatalogPricing(row);
        return {
          itemId: row.id,
          name: row.name?.trim() || `#${row.id}`,
          unitPrice: pricing.sellingPrice,
          costPrice: pricing.costPrice,
          markupPercentage: pricing.markupPercentage,
          defaultMarkup: pricing.defaultMarkup,
          installationHours: pricing.installationHours,
          isComposite: true,
        };
      }),
    );
  }

  function voidCatalogueAddMany(payloads: GroupLinkedItemAddPayload[]) {
    if (readOnly || payloads.length === 0) return;
    addParts(
      payloads.map((payload) => ({
        itemId: payload.itemId,
        name: payload.name,
        unitPrice: payload.unitPrice,
        costPrice: payload.costPrice,
        markupPercentage: payload.markupPercentage,
        defaultMarkup: payload.defaultMarkup,
        installationHours: payload.installationHours,
        isComposite: payload.isComposite,
        groupId: payload.groupId,
        groupName: payload.groupName,
      })),
    );
  }

  function voidItemAddMany(rows: Item[]) {
    if (readOnly || rows.length === 0) return;
    addParts(
      rows.map((row) => {
        const pricing = quotationDraftLineCatalogPricing(row);
        return {
          itemId: row.id,
          name: row.name?.trim() || `#${row.id}`,
          unitPrice: pricing.sellingPrice,
          costPrice: pricing.costPrice,
          markupPercentage: pricing.markupPercentage,
          defaultMarkup: pricing.defaultMarkup,
          installationHours: pricing.installationHours,
          isComposite: false,
        };
      }),
    );
  }

  const isListTab = tab === "prebuild" || tab === "catalogue" || tab === "items";
  const catalogueDetailOpen = tab === "catalogue" && catalogueGroupId != null;

  return (
    <div className="w-full shrink-0 overflow-hidden rounded-none border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <div className="border-b border-slate-200 bg-slate-50/90 px-1 dark:border-slate-800 dark:bg-slate-900/50">
        <AppTabs
          variant="module"
          tabs={[
            { id: "billable", label: t("partsLabourTabBillable") },
            { id: "prebuild", label: t("partsLabourTabPrebuild") },
            { id: "catalogue", label: t("partsLabourTabCatalogue") },
            { id: "items", label: t("partsLabourTabItems") },
          ]}
          value={tab}
          onValueChange={(id) => {
            if (id === "prebuild" || id === "catalogue" || id === "items" || id === "billable") {
              setPartsLabourTab(id);
            }
          }}
          ariaLabel={t("partsLabourTabsAria")}
          panelIdPrefix="quotation-parts-labour"
          className="border-b-0"
        />
      </div>

      <div
        className={
          isListTab && !catalogueDetailOpen
            ? "min-w-0"
            : "min-w-0 space-y-5 px-4 py-4 sm:px-5 sm:py-5"
        }
      >
        {tab === "billable" ? (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {t("partsLabourTabBillable")}
              </h2>
              {!readOnly ? <QuotationAddPartSearch onPick={(pick) => addPart(pick)} /> : null}
            </div>
            <section className="space-y-3">
              <div>
                <h3 className="text-[13px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                  {t("partsLabourBillableParts")}
                </h3>
              </div>
              <QuotationDraftCompositeLines
                hideWhenEmpty={false}
                pins={pins}
                saving={false}
                locale={loc}
                labels={labels}
                totalLabel={t("billableMaterialsTotal")}
                emptyHint={t("partsLabourBillablePartsEmpty")}
                onDuplicateLine={(li) => {
                  const current = pinsRef.current;
                  const line = current[li];
                  if (!line) return;
                  onPinsChange([
                    ...current.slice(0, li + 1),
                    { ...line, id: newQuotationDraftId("line"), pin_count: 1, quantity: 1 },
                    ...current.slice(li + 1),
                  ]);
                }}
                onRemoveLines={(indices) => {
                  const drop = new Set(indices);
                  onPinsChange(pinsRef.current.filter((_, i) => !drop.has(i)));
                }}
                onQuantityChange={handleQuantityChange}
                onPricingChange={handlePricingChange}
                readOnly={readOnly}
              />
            </section>

            <section className="space-y-3">
              <div>
                <h3 className="text-[13px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                  {t("partsLabourBillableLabour")}
                </h3>
              </div>
              <QuotationDraftSectionServices
                services={services}
                readOnly={readOnly}
                showAddForm
                onChange={onServicesChange}
                getFormDraft={getFormDraft}
                restoreFormDraft={restoreFormDraft}
              />
            </section>

            <QuotationBillableSummary
              section={{ services, section_pins: pins, plots: sectionForTotal.plots ?? [] }}
              locale={loc}
            />
          </div>
        ) : null}

        {tab === "prebuild" ? (
          <CompositeItemsPanel
            embedded
            basePath={routes.dashboard.compositeItems}
            returnHref={returnHref}
            addActionLabel={readOnly ? undefined : t("partsLabourAddItem")}
            onAdd={readOnly ? undefined : voidPrebuildAdd}
            onAddMany={readOnly ? undefined : voidPrebuildAddMany}
          />
        ) : null}

        {tab === "catalogue" ? (
          catalogueGroupId == null ? (
            <GroupsPanel
              embedded
              basePath={routes.dashboard.groups}
              returnHref={returnHref}
              onOpenDetail={(group) => setCatalogueGroupId(group.id)}
            />
          ) : (
            <GroupDetailScreen
              groupId={catalogueGroupId}
              embedded
              listBackHref={returnHref}
              addActionLabel={readOnly ? undefined : t("partsLabourAddItem")}
              onAddLinkedItem={readOnly ? undefined : voidCatalogueAdd}
              onAddManyLinkedItems={readOnly ? undefined : voidCatalogueAddMany}
              onOpenGroup={(id) => setCatalogueGroupId(id)}
              onBackToList={() => setCatalogueGroupId(null)}
            />
          )
        ) : null}

        {tab === "items" ? (
          <QuotationSectionItemsTab
            addActionLabel={readOnly ? undefined : t("partsLabourAddItem")}
            onAdd={readOnly ? undefined : voidItemAdd}
            onAddMany={readOnly ? undefined : voidItemAddMany}
          />
        ) : null}
      </div>
    </div>
  );
}
