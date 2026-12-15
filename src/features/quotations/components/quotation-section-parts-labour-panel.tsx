"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import type {
  QuotationDraftLine,
  QuotationDraftServiceLine,
} from "@/features/quotations/types/quotation-draft.types";
import {
  QuotationDraftCompositeLines,
  QuotationDraftPriceTotalBar,
  type CompositeLineLabels,
} from "@/features/quotations/components/quotation-draft-composite-lines";
import { QuotationDraftSectionServices } from "@/features/quotations/components/quotation-draft-section-services";
import {
  QuotationSectionCatalogueBrowser,
  type CatalogueAddPayload,
} from "@/features/quotations/components/quotation-section-catalogue-browser";
import {
  QuotationSectionPrebuildBrowser,
  type PrebuildAddPayload,
} from "@/features/quotations/components/quotation-section-prebuild-browser";
import { QuotationSectionOneOffAdd } from "@/features/quotations/components/quotation-section-one-off-add";
import { draftPinTotal, draftSectionTotal } from "@/features/quotations/utils/quotation-draft-compute.util";
import { newQuotationDraftId } from "@/features/quotations/utils/quotation-draft-id.util";
import { AppTabs } from "@/shared/ui";

export type PartsLabourTab = "billable" | "prebuild" | "catalogue" | "oneoff";

type Props = {
  pins: QuotationDraftLine[];
  services: QuotationDraftServiceLine[];
  readOnly?: boolean;
  onPinsChange: (next: QuotationDraftLine[]) => void;
  onServicesChange: (next: QuotationDraftServiceLine[]) => void;
  getFormDraft?: () => unknown;
  restoreFormDraft?: (draft: unknown) => void;
  /** Full section used only for section total (pins + services + plots). */
  sectionForTotal: {
    services?: QuotationDraftServiceLine[];
    section_pins?: QuotationDraftLine[];
    plots: Array<{ pins: QuotationDraftLine[] }>;
  };
};

function lineFromAdd(payload: {
  itemId: number;
  name: string;
  unitPrice: number;
  quantity: number;
  isComposite?: boolean;
  groupId?: number | null;
  groupName?: string | null;
}): QuotationDraftLine {
  return {
    id: newQuotationDraftId("line"),
    pin_id: null,
    composite_item_id: payload.itemId,
    name: payload.name,
    quantity: payload.quantity > 0 ? payload.quantity : 1,
    selling_price: payload.unitPrice >= 0 ? payload.unitPrice : 0,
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
  const [tab, setTab] = React.useState<PartsLabourTab>("billable");

  const pinsRef = React.useRef(pins);
  pinsRef.current = pins;
  const onPinsChangeRef = React.useRef(onPinsChange);
  onPinsChangeRef.current = onPinsChange;

  const labels = React.useMemo<CompositeLineLabels>(
    () => ({
      duplicateLine: t("duplicateLine"),
      removeLine: t("removeLine"),
      rowActions: t("rowActions"),
      unitPrice: t("unitPrice"),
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

  const appendPin = React.useCallback((line: QuotationDraftLine) => {
    onPinsChangeRef.current([...pinsRef.current, line]);
    setTab("billable");
  }, []);

  function handleCatalogueAdd(payload: CatalogueAddPayload) {
    appendPin(
      lineFromAdd({
        itemId: payload.itemId,
        name: payload.name,
        unitPrice: payload.unitPrice,
        quantity: payload.quantity,
        isComposite: payload.isComposite,
        groupId: payload.groupId,
        groupName: payload.groupName,
      }),
    );
  }

  function handlePrebuildAdd(payload: PrebuildAddPayload) {
    appendPin(
      lineFromAdd({
        itemId: payload.itemId,
        name: payload.name,
        unitPrice: payload.unitPrice,
        quantity: payload.quantity,
        isComposite: true,
      }),
    );
  }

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

  return (
    <div className="space-y-4">
      <AppTabs
        tabs={[
          { id: "billable", label: t("partsLabourTabBillable") },
          { id: "prebuild", label: t("partsLabourTabPrebuild") },
          { id: "catalogue", label: t("partsLabourTabCatalogue") },
          { id: "oneoff", label: t("partsLabourTabOneOff") },
        ]}
        value={tab}
        onValueChange={(id) => {
          if (id === "prebuild" || id === "catalogue" || id === "oneoff" || id === "billable") {
            setTab(id);
          }
        }}
        ariaLabel={t("partsLabourTabsAria")}
        panelIdPrefix="quotation-parts-labour"
      />

      <div className="space-y-4">
        {tab === "billable" ? (
          <div className="space-y-6">
            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  {t("partsLabourBillableParts")}
                </h3>
              </div>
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
                readOnly={readOnly}
              />
              {pins.length > 0 ? (
                <QuotationDraftPriceTotalBar
                  label={t("materialsTotal")}
                  amount={materialsTotal}
                  locale={loc}
                  showMenuSpacer={!readOnly}
                  showQtySpacer
                />
              ) : null}
            </section>

            <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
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
              showQtySpacer
              className="border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        ) : null}

        {tab === "prebuild" ? (
          <QuotationSectionPrebuildBrowser readOnly={readOnly} onAdd={handlePrebuildAdd} />
        ) : null}

        {tab === "catalogue" ? (
          <QuotationSectionCatalogueBrowser readOnly={readOnly} onAdd={handleCatalogueAdd} />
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
                  isComposite: payload.isComposite,
                }),
              )
            }
          />
        ) : null}
      </div>
    </div>
  );
}
