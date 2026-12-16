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
  QuotationDraftPriceTotalBar,
  type CompositeLineLabels,
  type CompositeLinePricingPatch,
} from "@/features/quotations/components/quotation-draft-composite-lines";
import { QuotationDraftSectionServices } from "@/features/quotations/components/quotation-draft-section-services";
import { QuotationAddQuantityModal } from "@/features/quotations/components/quotation-add-quantity-modal";
import { QuotationSectionOneOffAdd } from "@/features/quotations/components/quotation-section-one-off-add";
import { draftPinTotal, draftSectionTotal } from "@/features/quotations/utils/quotation-draft-compute.util";
import { newQuotationDraftId } from "@/features/quotations/utils/quotation-draft-id.util";
import { routes } from "@/shared/config/routes";
import { AppTabs } from "@/shared/ui";

export type PartsLabourTab = "billable" | "prebuild" | "catalogue" | "oneoff";

const PL_TAB_QUERY = "pl_tab";

function parsePartsLabourTab(raw: string | null | undefined): PartsLabourTab {
  if (raw === "prebuild" || raw === "catalogue" || raw === "oneoff" || raw === "billable") {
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

type PendingAdd = {
  itemId: number;
  name: string;
  unitPrice: number;
  costPrice?: number;
  markupPercentage?: number;
  defaultMarkup?: number;
  installationHours?: number;
  isComposite?: boolean;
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
  const [pendingAdd, setPendingAdd] = React.useState<PendingAdd | null>(null);

  const pinsRef = React.useRef(pins);
  pinsRef.current = pins;
  const onPinsChangeRef = React.useRef(onPinsChange);
  onPinsChangeRef.current = onPinsChange;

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

  const materialsTotal = pins.reduce((acc, ln) => acc + draftPinTotal(ln), 0);
  const sectionTotal = draftSectionTotal({
    services,
    section_pins: pins,
    plots: sectionForTotal.plots ?? [],
  });

  const appendPin = React.useCallback(
    (line: QuotationDraftLine) => {
      onPinsChangeRef.current([...pinsRef.current, line]);
      setCatalogueGroupId(null);
      setPartsLabourTab("billable");
    },
    [setPartsLabourTab],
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
    setPendingAdd({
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
    setPendingAdd({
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

  const isListTab = tab === "prebuild" || tab === "catalogue";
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
            { id: "oneoff", label: t("partsLabourTabOneOff") },
          ]}
          value={tab}
          onValueChange={(id) => {
            if (id === "prebuild" || id === "catalogue" || id === "oneoff" || id === "billable") {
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
            <section className="space-y-3">
              <h3 className="text-[13px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                {t("partsLabourBillableParts")}
              </h3>
              <QuotationDraftCompositeLines
                hideWhenEmpty={false}
                pins={pins}
                saving={false}
                locale={loc}
                labels={labels}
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
              {pins.length > 0 ? (
                <QuotationDraftPriceTotalBar
                  label={t("materialsTotal")}
                  amount={materialsTotal}
                  locale={loc}
                  showMenuSpacer={!readOnly}
                />
              ) : null}
            </section>

            <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
              <h3 className="text-[13px] font-semibold tracking-tight text-slate-800 dark:text-slate-100">
                {t("partsLabourBillableLabour")}
              </h3>
              <QuotationDraftSectionServices
                services={services}
                readOnly={readOnly}
                showAddForm
                onChange={onServicesChange}
                getFormDraft={getFormDraft}
                restoreFormDraft={restoreFormDraft}
              />
            </section>

            <QuotationDraftPriceTotalBar
              label={t("sectionTotal")}
              amount={sectionTotal}
              locale={loc}
              showMenuSpacer={!readOnly}
              className="border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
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
              onOpenGroup={(id) => setCatalogueGroupId(id)}
              onBackToList={() => setCatalogueGroupId(null)}
            />
          )
        ) : null}

        {tab === "oneoff" ? (
          <QuotationSectionOneOffAdd
            readOnly={readOnly}
            onAdd={(payload) =>
              appendPin(
                lineFromAdd({
                  itemId: payload.itemId,
                  name: payload.name,
                  unitPrice: payload.unitPrice,
                  quantity: payload.quantity,
                  costPrice: payload.costPrice,
                  markupPercentage: payload.markupPercentage,
                  defaultMarkup: payload.defaultMarkup,
                  installationHours: payload.installationHours,
                  isComposite: payload.isComposite,
                }),
              )
            }
          />
        ) : null}
      </div>

      <QuotationAddQuantityModal
        open={pendingAdd != null}
        itemName={pendingAdd?.name ?? ""}
        onClose={() => setPendingAdd(null)}
        onConfirm={(quantity) => {
          if (!pendingAdd) return;
          appendPin(
            lineFromAdd({
              itemId: pendingAdd.itemId,
              name: pendingAdd.name,
              unitPrice: pendingAdd.unitPrice,
              quantity,
              costPrice: pendingAdd.costPrice,
              markupPercentage: pendingAdd.markupPercentage,
              defaultMarkup: pendingAdd.defaultMarkup,
              installationHours: pendingAdd.installationHours,
              isComposite: pendingAdd.isComposite,
              groupId: pendingAdd.groupId,
              groupName: pendingAdd.groupName,
            }),
          );
          setPendingAdd(null);
        }}
      />
    </div>
  );
}
