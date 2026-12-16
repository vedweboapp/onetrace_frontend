"use client";

import * as React from "react";
import { ArrowRightLeft, Check, ChevronDown, Copy, Pencil, Trash2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import {
  catalogSellingPriceNumber,
  catalogSellingPriceString,
  parseItemSellingPrice,
} from "@/features/items/utils/item-selling-price.util";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import type { Group, GroupItemRef } from "@/features/groups/types/group.types";
import type { QuotationDraft, QuotationDraftLine, QuotationDraftPlot, QuotationDraftSection } from "@/features/quotations/types/quotation-draft.types";
import { buildQuotationScopeReturnHref } from "@/features/quotations/utils/quotation-block-scope.util";
import { buildQuotationCompositeScopeHref } from "@/features/quotations/utils/quotation-composite-scope-nav.util";
import { parseQuoteCategoryParam } from "@/features/quotations/constants/quotation-category";
import { quotationDraftLineDisplayName } from "@/features/quotations/utils/quotation-draft-composite-aggregate.util";
import { saveQuotationScopePinDetails } from "@/features/quotations/utils/quotation-composite-scope-pins.util";
import { newQuotationDraftId } from "@/features/quotations/utils/quotation-draft-id.util";
import {
  draftGrandTotal,
  draftPinTotal,
  draftPlotTotal,
  draftSectionTotal,
  draftServiceLineTotal,
} from "@/features/quotations/utils/quotation-draft-compute.util";
import { reorderArray } from "@/features/quotations/utils/quotation-draft-ops.util";
import { resolveQuotationDraftLineGroup } from "@/features/quotations/utils/quotation-draft-line-group.util";
import { quotationDraftLineCatalogPricing } from "@/features/quotations/utils/quotation-draft-line-catalog.util";
import {
  QuotationDraftCompositeLines,
  type CompositeLineLabels,
  type CompositeLinePricingPatch,
} from "@/features/quotations/components/quotation-draft-composite-lines";
import {
  buildQuotationSectionScopeHref,
  writeQuotationSectionScopeSession,
} from "@/features/quotations/utils/quotation-section-scope.util";
import { formatMoneyDisplay, parseMoneyValue } from "@/features/quotations/utils/quotation-level-pricing.util";
import { isOptionalQuoteSection } from "@/features/quotations/utils/quotation-section-type.util";
import { cn } from "@/core/utils/http.util";
import { useQuickCreate } from "@/shared/hooks/use-quick-create";
import { useQuickCreateReturn, type QuickCreateSelectApplied } from "@/shared/hooks/use-quick-create-return";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
import { AppButton, AppModal, AppTabs, CheckmarkSelect, DataTableRowActionsMenu, FieldErrorText, FieldGroup, MoneyInput, NumericInput, surfaceInputClassName } from "@/shared/ui";
import type { CheckmarkSelectOption } from "@/shared/ui";

type DndPayload =
  | { scope: "section"; fromIndex: number }
  | { scope: "plot"; sectionIndex: number; fromIndex: number }
  | { scope: "line"; sectionIndex: number; plotIndex: number; fromIndex: number }
  | { scope: "section-line"; sectionIndex: number; fromIndex: number };

const DND_TYPE = "application/x-quotation-draft";

const DUPLICATE_COUNT_MIN = 1;
const DUPLICATE_COUNT_MAX = 50;

type DraftRowPick = {
  groupId: string;
  compositeId: string;
  /** Catalog quantity entered when adding a composite/item line. */
  quantity: string;
  /** Unit selling price (SP) for the picked item; defaults from catalog when item changes. */
  unitPrice: string;
};

function normalizeRowPick(raw: Partial<DraftRowPick> | undefined | null): DraftRowPick {
  return {
    groupId: typeof raw?.groupId === "string" ? raw.groupId : "",
    compositeId: typeof raw?.compositeId === "string" ? raw.compositeId : "",
    quantity: typeof raw?.quantity === "string" && raw.quantity.trim() !== "" ? raw.quantity : "1",
    unitPrice: typeof raw?.unitPrice === "string" ? raw.unitPrice : "",
  };
}

function catalogUnitPriceForItem(itemRows: Item[], compositeId: string): string {
  const id = Number.parseInt(compositeId, 10);
  if (!Number.isFinite(id) || id <= 0) return "";
  const picked = itemRows.find((r) => r.id === id);
  return catalogSellingPriceString(picked);
}

function withPickedItemUnitPrice(itemRows: Item[], pick: DraftRowPick, compositeId: string): DraftRowPick {
  return { ...pick, compositeId, unitPrice: catalogUnitPriceForItem(itemRows, compositeId) };
}

function resolveRowPickUnitPrice(itemRows: Item[], row: DraftRowPick): number {
  const fromRow = parseItemSellingPrice(row.unitPrice);
  if (fromRow > 0) return fromRow;
  const id = Number.parseInt(row.compositeId, 10);
  if (!Number.isFinite(id) || id <= 0) return 0;
  const picked = itemRows.find((r) => r.id === id);
  return catalogSellingPriceNumber(picked);
}

function parseRowPickQuantity(raw: string): number {
  const n = Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(n) || n <= 0) return 1;
  return n;
}

function clampDuplicateCount(n: number): number {
  if (!Number.isFinite(n)) return DUPLICATE_COUNT_MIN;
  return Math.min(DUPLICATE_COUNT_MAX, Math.max(DUPLICATE_COUNT_MIN, Math.floor(n)));
}

function draftCompositeRowKey(sectionId: string, plotId: string | null) {
  return plotId == null ? `sec:${sectionId}` : `plot:${sectionId}:${plotId}`;
}

function draftSectionMaterialsCount(section: QuotationDraftSection): number {
  const direct = Array.isArray(section.section_pins) ? section.section_pins.length : 0;
  const fromPlots = (section.plots ?? []).reduce((acc, plot) => acc + (plot.pins?.length ?? 0), 0);
  return direct + fromPlots;
}

function draftSectionServicesCount(section: QuotationDraftSection): number {
  return Array.isArray(section.services) ? section.services.length : 0;
}

function draftSectionPlotsPinsPreview(
  section: QuotationDraftSection,
  t: (key: string, values?: Record<string, number>) => string,
): string | null {
  const plots = section.plots?.length ?? 0;
  const pins = draftSectionMaterialsCount(section);
  if (plots <= 0 && pins <= 0) return null;
  return t("sectionPlotsPinsPreview", { plots, pins });
}

function draftSectionServicesMaterialsPreview(
  section: QuotationDraftSection,
  t: (key: string, values?: Record<string, number>) => string,
): string | null {
  const service = draftSectionServicesCount(section);
  const materials = draftSectionMaterialsCount(section);
  if (service > 0 && materials > 0) return t("sectionServiceMaterialsPreview", { service, materials });
  if (service > 0) return t("sectionServicePreview", { count: service });
  if (materials > 0) return t("sectionMaterialsPreview", { count: materials });
  return null;
}

type SectionLinePreview = {
  id: string;
  name: string;
  amount: number;
  kind: "service" | "item";
  meta?: string | null;
};

function draftSectionGroupedLinePreviews(section: QuotationDraftSection): {
  services: SectionLinePreview[];
  items: SectionLinePreview[];
} {
  const services: SectionLinePreview[] = [];
  const items: SectionLinePreview[] = [];
  for (const row of section.services ?? []) {
    const hours =
      typeof row.time_hours === "number" && Number.isFinite(row.time_hours) && row.time_hours > 0
        ? row.time_hours
        : 1;
    services.push({
      id: row.id,
      name: row.item_name?.trim() || (row.item_id != null ? `#${row.item_id}` : "—"),
      amount: draftServiceLineTotal(row),
      kind: "service",
      meta: hours !== 1 ? `${hours}` : null,
    });
  }
  for (const pin of section.section_pins ?? []) {
    items.push({
      id: pin.id,
      name: pin.name?.trim() || (pin.composite_item_id != null ? `#${pin.composite_item_id}` : "—"),
      amount: draftPinTotal(pin),
      kind: "item",
    });
  }
  return { services, items };
}

function QuotationDraftQuoteTotalBar({
  amount,
  locale,
  label,
  hint,
}: {
  amount: number;
  locale: string;
  label: string;
  hint?: string | null;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-900/60 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
        {hint ? <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p> : null}
      </div>
      <p className="text-xl font-semibold tabular-nums tracking-tight text-slate-900 dark:text-slate-50">
        {formatMoneyDisplay(amount, locale)}
      </p>
    </div>
  );
}

const inlineEditClassName =
  "appearance-none border-0 bg-transparent px-0 py-0 text-inherit shadow-none ring-0 outline-none focus:border-0 focus:ring-0 focus:outline-none";

function syncTextareaToContent(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "0px";
  el.style.height = `${el.scrollHeight}px`;
}

type DraftAutosizeTitleTextareaProps = Omit<
  React.TextareaHTMLAttributes<HTMLTextAreaElement>,
  "value" | "onChange" | "rows"
> & {
  value: string;
  onValueChange: (next: string) => void;
};

/** Single-line min height; grows with content — no max-height scrollbar. */
function DraftAutosizeTitleTextarea({
  value,
  onValueChange,
  className,
  onPointerDown,
  ...rest
}: DraftAutosizeTitleTextareaProps) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const sync = React.useCallback(() => {
    syncTextareaToContent(ref.current);
  }, []);

  React.useLayoutEffect(() => {
    sync();
  }, [value, sync]);

  return (
    <textarea
      ref={ref}
      value={value}
      rows={1}
      className={cn(
        inlineEditClassName,
        "min-w-0 w-fit max-w-full cursor-text resize-none overflow-hidden py-1 leading-snug",
        className,
      )}
      onChange={(e) => onValueChange(e.target.value)}
      onPointerDown={(e) => {
        e.stopPropagation();
        onPointerDown?.(e);
      }}
      {...rest}
    />
  );
}

function parseDnd(raw: string): DndPayload | null {
  try {
    const v = JSON.parse(raw) as DndPayload;
    if (!v || typeof v !== "object") return null;
    return v;
  } catch {
    return null;
  }
}

function draftSummaryKeyToggle(
  e: React.KeyboardEvent<HTMLElement>,
  isOpen: boolean,
  setOpen: (next: boolean) => void,
) {
  if (e.key !== "Enter" && e.key !== " ") return;
  const t = e.target as HTMLElement;
  if (t.closest("textarea, input") || t.closest("[data-draft-row-actions]")) return;
  e.preventDefault();
  setOpen(!isOpen);
}

function DraftCompositeAddRow({
  idPrefix,
  saving,
  groupOptions,
  compositeOptions,
  groupId,
  compositeId,
  quantity,
  unitPrice,
  onGroupChange,
  onCompositeChange,
  onQuantityChange,
  onUnitPriceChange,
  onSave,
  saveDisabled,
  showNoItemsMessage,
  saveLabel,
  onGroupAdd,
  addGroupAriaLabel,
  addGroupLabel,
  onCompositeAdd,
  addCompositeAriaLabel,
  addCompositeLabel,
}: {
  idPrefix: string;
  saving: boolean;
  groupOptions: CheckmarkSelectOption[];
  compositeOptions: CheckmarkSelectOption[];
  groupId: string;
  compositeId: string;
  quantity: string;
  unitPrice: string;
  onGroupChange: (v: string) => void;
  onCompositeChange: (v: string) => void;
  onQuantityChange: (v: string) => void;
  onUnitPriceChange: (v: string) => void;
  onSave: () => void;
  saveDisabled: boolean;
  showNoItemsMessage: boolean;
  saveLabel: string;
  onGroupAdd?: () => void;
  addGroupAriaLabel?: string;
  addGroupLabel?: string;
  onCompositeAdd?: () => void;
  addCompositeAriaLabel?: string;
  addCompositeLabel?: string;
}) {
  const tDraw = useTranslations("Dashboard.projects.drawings.editor");
  const t = useTranslations("Dashboard.quotations.draft");
  const qtyId = `${idPrefix}-qty`;
  const unitId = `${idPrefix}-unit`;
  return (
    <div className="w-full min-w-0 space-y-1.5" data-draft-composite-add>
      <div className="flex max-w-4xl min-w-0 flex-row flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 sm:min-w-[11rem]">
          <CheckmarkSelect
            id={`${idPrefix}-group`}
            portaled
            searchable
            listLabel={`${tDraw("chooseGroup")} *`}
            options={groupOptions}
            value={groupId}
            emptyLabel={tDraw("allGroups")}
            disabled={saving}
            onChange={onGroupChange}
            onAdd={onGroupAdd}
            addAriaLabel={addGroupAriaLabel}
            addLabel={addGroupLabel}
            className="w-full"
          />
        </div>
        <div className="min-w-0 flex-[1.25] sm:min-w-[12rem]">
          <CheckmarkSelect
            id={`${idPrefix}-composite`}
            portaled
            searchable
            listLabel={`${t("chooseItem")} *`}
            options={compositeOptions}
            value={compositeId}
            emptyLabel={t("selectItem")}
            disabled={compositeOptions.length <= 1 || saving}
            onChange={onCompositeChange}
            onAdd={onCompositeAdd}
            addAriaLabel={addCompositeAriaLabel}
            addLabel={addCompositeLabel}
            className="w-full"
          />
        </div>
        <div className="w-[6.5rem] shrink-0 sm:w-28">
          <NumericInput
            id={qtyId}
            integer
            value={quantity}
            onChange={onQuantityChange}
            disabled={saving}
            aria-label={t("qty")}
            placeholder={t("qty")}
            className="w-full"
          />
        </div>
        <div className="w-[7.5rem] shrink-0 sm:w-32">
          <MoneyInput
            id={unitId}
            size="sm"
            value={unitPrice}
            onChange={(e) => onUnitPriceChange(e.target.value)}
            disabled={saving || !compositeId}
            aria-label={t("unitPrice")}
            placeholder={t("unitPrice")}
            className="w-full"
            min={0}
            step="0.01"
          />
        </div>
        <AppButton type="button" variant="secondary" size="sm" disabled={saveDisabled || saving} onClick={onSave}>
          {saveLabel}
        </AppButton>
      </div>
      {showNoItemsMessage ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">{t("noItems")}</p>
      ) : null}
    </div>
  );
}



type DuplicatePrompt =
  | { kind: "section"; si: number }
  | { kind: "plot"; si: number; pi: number }
  | { kind: "line"; si: number; pi: number; li: number }
  | { kind: "section-line"; si: number; li: number };

type Props = {
  draft: QuotationDraft | null;
  onDraftChange: React.Dispatch<React.SetStateAction<QuotationDraft | null>>;
  saving: boolean;
  canShow: boolean;
  /** When true, scope is view-only: no edits, adds, deletes, or drag-reorder. */
  readOnly?: boolean;
  /**
   * When false (project quotations), hide add-section and add-item controls.
   * Service/manual quotations keep these enabled (default).
   */
  allowManualLines?: boolean;
  /** Persist create-form values before leaving Scope & Pricing (pin / composite detail). */
  onBeforeLeavePage?: () => void;
  /**
   * Service quotations: Scope & pricing is split into Primary / Optional section lists.
   * Clicking a section opens the section detail page.
   */
  sectionKindTabs?: boolean;
  /** When returning from section detail, open the matching Primary/Optional tab. */
  initialScopeKindTab?: "primary" | "optional";
};

export function QuotationDraftComposer({
  draft,
  onDraftChange,
  saving,
  canShow,
  readOnly = false,
  allowManualLines = true,
  onBeforeLeavePage,
  sectionKindTabs = false,
  initialScopeKindTab = "primary",
}: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const tDraw = useTranslations("Dashboard.projects.drawings.editor");
  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";
  const compositeFormId = React.useId();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const quoteCategory = parseQuoteCategoryParam(searchParams.get("quote_category"));
  const [newSectionName, setNewSectionName] = React.useState("");
  const [scopeKindTab, setScopeKindTab] = React.useState<"primary" | "optional">(initialScopeKindTab);
  const [rowPick, setRowPick] = React.useState<Record<string, DraftRowPick>>({});
  const [groups, setGroups] = React.useState<Group[]>([]);
  const [itemRows, setItemRows] = React.useState<Item[]>([]);
  const [groupItemsByGroupId, setGroupItemsByGroupId] = React.useState<Record<string, GroupItemRef[]>>({});
  const [openSectionIds, setOpenSectionIds] = React.useState<Set<string>>(() => new Set());
  const [openPlotIds, setOpenPlotIds] = React.useState<Set<string>>(() => new Set());
  /** Collapsed line lists on service Scope & pricing section cards (expanded by default). */
  const [collapsedScopePreviewIds, setCollapsedScopePreviewIds] = React.useState<Set<string>>(() => new Set());
  const [sectionTitleEditId, setSectionTitleEditId] = React.useState<string | null>(null);
  const [sectionTitleEditOriginal, setSectionTitleEditOriginal] = React.useState<string | null>(null);
  const [duplicatePrompt, setDuplicatePrompt] = React.useState<DuplicatePrompt | null>(null);
  const [duplicateCountInput, setDuplicateCountInput] = React.useState("1");
  const [duplicateCountError, setDuplicateCountError] = React.useState<string | null>(null);
  const duplicateCountFieldId = React.useId();

  const compositeLineLabels = React.useMemo<CompositeLineLabels>(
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

  const groupOptions = React.useMemo(
    () => [{ value: "", label: tDraw("allGroups") }, ...groups.map((g) => ({ value: String(g.id), label: g.name }))],
    [groups, tDraw],
  );

  const getCompositeOptions = React.useCallback(
    (groupId: string): CheckmarkSelectOption[] => {
      if (!groupId) {
        return [
          { value: "", label: t("selectItem") },
          ...itemRows.map((ci) => ({ value: String(ci.id), label: ci.name })),
        ];
      }
      const entries = groupItemsByGroupId[groupId];
      if (entries === undefined) {
        return [{ value: "", label: t("selectItem") }];
      }
      const itemNameById: Record<number, string> = {};
      for (const ci of itemRows) itemNameById[ci.id] = ci.name;
      const uniqueByItem = new Map<number, { value: string; label: string }>();
      for (const entry of entries) {
        if (uniqueByItem.has(entry.item)) continue;
        uniqueByItem.set(entry.item, {
          value: String(entry.item),
          label: entry.item_name ?? itemNameById[entry.item] ?? `#${entry.item}`,
        });
      }
      return [{ value: "", label: t("selectItem") }, ...Array.from(uniqueByItem.values())];
    },
    [itemRows, groupItemsByGroupId, t],
  );

  const pendingRowKeyRef = React.useRef<string | null>(null);

  const reloadGroupsAndItems = React.useCallback(async () => {
    try {
      const [gRes, iRes] = await Promise.all([fetchGroupsPage(1, 20, { dropdown: true }), fetchItemsPage(1, 20, { dropdown: true })]);
      setGroups(gRes.items);
      setItemRows(iRes.items);
    } catch {
      setGroups([]);
      setItemRows([]);
    }
  }, []);

  const getFormDraft = React.useCallback(
    () => ({ draft, rowPick, newSectionName }),
    [draft, rowPick, newSectionName],
  );

  const restoreFormDraft = React.useCallback(
    (saved: unknown) => {
      const data = saved as {
        draft?: QuotationDraft | null;
        rowPick?: Record<string, Partial<DraftRowPick>>;
        newSectionName?: string;
      };
      if (data.draft !== undefined) onDraftChange(data.draft);
      if (data.rowPick) {
        const next: Record<string, DraftRowPick> = {};
        for (const [key, value] of Object.entries(data.rowPick)) {
          next[key] = normalizeRowPick(value);
        }
        setRowPick(next);
      }
      if (typeof data.newSectionName === "string") setNewSectionName(data.newSectionName);
    },
    [onDraftChange],
  );

  const applyQuickCreateSelect = React.useCallback(({ selectTarget, selectId }: QuickCreateSelectApplied) => {
    const key = pendingRowKeyRef.current;
    if (!key) return;
    if (selectTarget === "group") {
      setRowPick((prev) => ({
        ...prev,
        [key]: { ...normalizeRowPick(prev[key]), groupId: selectId, compositeId: "", unitPrice: "" },
      }));
      void fetchGroup(Number.parseInt(selectId, 10))
        .then((row) => {
          setGroupItemsByGroupId((cur) => ({ ...cur, [selectId]: row.items ?? [] }));
        })
        .catch(() => {
          setGroupItemsByGroupId((cur) => ({ ...cur, [selectId]: [] }));
        });
    } else if (selectTarget === "item") {
      setRowPick((prev) => {
        const cur = normalizeRowPick(prev[key]);
        return { ...prev, [key]: withPickedItemUnitPrice(itemRows, cur, selectId) };
      });
    }
    pendingRowKeyRef.current = null;
  }, [itemRows]);

  const groupQuickCreate = useQuickCreate({
    kind: "group",
    getFormDraft: readOnly ? undefined : getFormDraft,
  });

  const itemQuickCreate = useQuickCreate({
    kind: "item",
    getFormDraft: readOnly ? undefined : getFormDraft,
  });

  const bindQuickCreateToRow = React.useCallback(
    (rowKey: string) => ({
      onGroupAdd: groupQuickCreate.onAdd
        ? () => {
            pendingRowKeyRef.current = rowKey;
            groupQuickCreate.onAdd?.();
          }
        : undefined,
      addGroupAriaLabel: groupQuickCreate.addAriaLabel,
      addGroupLabel: groupQuickCreate.addLabel,
      onCompositeAdd: itemQuickCreate.onAdd
        ? () => {
            pendingRowKeyRef.current = rowKey;
            itemQuickCreate.onAdd?.();
          }
        : undefined,
      addCompositeAriaLabel: itemQuickCreate.addAriaLabel,
      addCompositeLabel: itemQuickCreate.addLabel,
    }),
    [groupQuickCreate, itemQuickCreate],
  );

  useQuickCreateReturn({
    restoreFormDraft: readOnly ? undefined : restoreFormDraft,
    onReloadOptions: readOnly ? undefined : reloadGroupsAndItems,
    onApplySelect: readOnly ? () => {} : applyQuickCreateSelect,
  });

  React.useEffect(() => {
    if (readOnly || !canShow) return;
    let cancelled = false;
    (async () => {
      try {
        const [gRes, iRes] = await Promise.all([fetchGroupsPage(1, 20, { dropdown: true }), fetchItemsPage(1, 20, { dropdown: true })]);
        if (!cancelled) {
          setGroups(gRes.items);
          setItemRows(iRes.items);
        }
      } catch {
        if (!cancelled) {
          setGroups([]);
          setItemRows([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [readOnly, canShow]);

  function patchDraft(cb: (d: QuotationDraft) => QuotationDraft) {
    if (readOnly) return;
    onDraftChange((prev) => (prev ? cb(prev) : prev));
  }

  React.useEffect(() => {
    if (!readOnly || !draft?.sections.length) return;
    setOpenSectionIds(new Set(draft.sections.map((s) => s.id)));
    setOpenPlotIds(new Set(draft.sections.flatMap((s) => s.plots.map((p) => p.id))));
    setSectionTitleEditId(null);
    setSectionTitleEditOriginal(null);
  }, [readOnly, draft]);

  function addSection() {
    const trimmed = newSectionName.trim();
    if (!trimmed) return;
    const name = sanitizeTitleInput(trimmed);
    const id = newQuotationDraftId("sec");
    const kind = sectionKindTabs
      ? scopeKindTab === "optional"
        ? "optional"
        : "primary"
      : "project";
    patchDraft((d) => ({
      sections: [
        ...d.sections,
        {
          id,
          level_id: null,
          name,
          description: "",
          notes: "",
          included: true,
          kind,
          services: [],
          section_pins: [],
          plots: [],
        },
      ],
    }));
    setNewSectionName("");
    setOpenSectionIds((prev) => new Set(prev).add(id));
  }

  function duplicateSectionAt(si: number, count: number) {
    const n = clampDuplicateCount(count);
    patchDraft((d) => {
      const source = d.sections[si];
      if (!source) return d;
      const clones: QuotationDraftSection[] = [];
      for (let i = 0; i < n; i++) {
        clones.push({
          ...source,
          id: newQuotationDraftId("sec"),
          name: source.name,
          description: source.description ?? "",
          notes: source.notes ?? "",
          services: (source.services ?? []).map((ln) => ({ ...ln, id: newQuotationDraftId("svc") })),
          section_pins: (source.section_pins ?? []).map((ln) => ({ ...ln, id: newQuotationDraftId("line") })),
          plots: source.plots.map((p) => ({
            ...p,
            id: newQuotationDraftId("plot"),
            pins: p.pins.map((ln) => ({ ...ln, id: newQuotationDraftId("line") })),
          })),
        });
      }
      const sections = [...d.sections];
      sections.splice(si + 1, 0, ...clones);
      return { sections };
    });
  }

  function deleteSection(si: number) {
    patchDraft((d) => ({ sections: d.sections.filter((_, i) => i !== si) }));
  }

  /** Move a service section between Primary and Optional scope buckets. */
  function moveSectionKind(si: number, nextKind: "primary" | "optional") {
    patchDraft((d) => {
      const section = d.sections[si];
      if (!section) return d;
      return {
        sections: d.sections.map((s, i) => (i === si ? { ...s, kind: nextKind } : s)),
      };
    });
    setScopeKindTab(nextKind);
  }

  function duplicatePlotAt(si: number, pi: number, count: number) {
    const n = clampDuplicateCount(count);
    patchDraft((d) => {
      const sec = d.sections[si];
      const plot = sec?.plots[pi];
      if (!sec || !plot) return d;
      const clones: QuotationDraftPlot[] = [];
      for (let i = 0; i < n; i++) {
        clones.push({
          ...plot,
          id: newQuotationDraftId("plot"),
          name: plot.name,
          pins: plot.pins.map((ln) => ({ ...ln, id: newQuotationDraftId("line") })),
        });
      }
      const plots = [...sec.plots];
      plots.splice(pi + 1, 0, ...clones);
      return { sections: d.sections.map((s, i) => (i === si ? { ...s, plots } : s)) };
    });
  }

  function removePlot(si: number, pi: number) {
    patchDraft((d) => {
      const sections = d.sections.map((s, i) => (i === si ? { ...s, plots: s.plots.filter((_, j) => j !== pi) } : s));
      return { sections };
    });
  }

  function duplicateLineAt(si: number, pi: number, li: number, count: number) {
    const n = clampDuplicateCount(count);
    patchDraft((d) => {
      const line = d.sections[si]?.plots[pi]?.pins[li];
      if (!line) return d;
      const clones = Array.from({ length: n }, () => ({
        ...line,
        id: newQuotationDraftId("line"),
        pin_count: 1,
        quantity: 1,
      }));
      const plotPins = [...d.sections[si].plots[pi].pins];
      plotPins.splice(li + 1, 0, ...clones);
      return {
        sections: d.sections.map((s, i) =>
          i === si
            ? {
                ...s,
                plots: s.plots.map((p, j) => (j === pi ? { ...p, pins: plotPins } : p)),
              }
            : s,
        ),
      };
    });
  }

  function removeLine(si: number, pi: number, li: number) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) =>
        i === si
          ? {
              ...s,
              plots: s.plots.map((p, j) =>
                j === pi ? { ...p, pins: p.pins.filter((_, k) => k !== li) } : p,
              ),
            }
          : s,
      ),
    }));
  }

  function duplicateSectionLineAt(si: number, li: number, count: number) {
    const n = clampDuplicateCount(count);
    patchDraft((d) => {
      const sec = d.sections[si];
      if (!sec) return d;
      const prevPins = sec.section_pins ?? [];
      const line = prevPins[li];
      if (!line) return d;
      const clones = Array.from({ length: n }, () => ({
        ...line,
        id: newQuotationDraftId("line"),
        pin_count: 1,
        quantity: 1,
      }));
      const section_pins = [...prevPins];
      section_pins.splice(li + 1, 0, ...clones);
      return {
        sections: d.sections.map((s, i) => (i === si ? { ...s, section_pins } : s)),
      };
    });
  }

  function openDuplicatePrompt(next: DuplicatePrompt) {
    if (readOnly) return;
    setDuplicateCountInput("1");
    setDuplicateCountError(null);
    setDuplicatePrompt(next);
  }

  function closeDuplicatePrompt() {
    if (saving) return;
    setDuplicatePrompt(null);
    setDuplicateCountError(null);
  }

  function confirmDuplicatePrompt() {
    if (!duplicatePrompt || readOnly) return;
    const raw = duplicateCountInput.trim();
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < DUPLICATE_COUNT_MIN || parsed > DUPLICATE_COUNT_MAX) {
      setDuplicateCountError(t("duplicateCountInvalid"));
      return;
    }
    const n = clampDuplicateCount(parsed);
    const p = duplicatePrompt;
    setDuplicatePrompt(null);
    setDuplicateCountInput("1");
    setDuplicateCountError(null);
    switch (p.kind) {
      case "section":
        duplicateSectionAt(p.si, n);
        break;
      case "plot":
        duplicatePlotAt(p.si, p.pi, n);
        break;
      case "line":
        duplicateLineAt(p.si, p.pi, p.li, n);
        break;
      case "section-line":
        duplicateSectionLineAt(p.si, p.li, n);
        break;
    }
  }

  function removeSectionLine(si: number, li: number) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) =>
        i === si ? { ...s, section_pins: (s.section_pins ?? []).filter((_, k) => k !== li) } : s,
      ),
    }));
  }

  function removeSectionCompositeLines(si: number, indices: number[]) {
    const sorted = [...indices].sort((a, b) => b - a);
    patchDraft((d) => {
      const pins = [...(d.sections[si]?.section_pins ?? [])];
      for (const li of sorted) pins.splice(li, 1);
      return {
        sections: d.sections.map((s, i) => (i === si ? { ...s, section_pins: pins } : s)),
      };
    });
  }

  function removePlotCompositeLines(si: number, pi: number, indices: number[]) {
    const sorted = [...indices].sort((a, b) => b - a);
    patchDraft((d) => {
      const plot = d.sections[si]?.plots[pi];
      if (!plot) return d;
      const pins = [...plot.pins];
      for (const li of sorted) pins.splice(li, 1);
      return {
        sections: d.sections.map((s, i) =>
          i === si ? { ...s, plots: s.plots.map((p, j) => (j === pi ? { ...p, pins } : p)) } : s,
        ),
      };
    });
  }

  function updateSectionLine(si: number, li: number, patch: Partial<QuotationDraftLine>) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) =>
        i === si
          ? {
              ...s,
              section_pins: (s.section_pins ?? []).map((ln, k) => (k === li ? { ...ln, ...patch } : ln)),
            }
          : s,
      ),
    }));
  }

  function patchSectionLines(si: number, lineIndices: number[], patch: CompositeLinePricingPatch | Partial<QuotationDraftLine>) {
    const touch = new Set(lineIndices);
    patchDraft((d) => ({
      sections: d.sections.map((s, i) =>
        i === si
          ? {
              ...s,
              section_pins: (s.section_pins ?? []).map((ln, k) => (touch.has(k) ? { ...ln, ...patch } : ln)),
            }
          : s,
      ),
    }));
  }

  function updateLine(si: number, pi: number, li: number, patch: Partial<QuotationDraftLine>) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) =>
        i === si
          ? {
              ...s,
              plots: s.plots.map((p, j) =>
                j === pi
                  ? {
                      ...p,
                      pins: p.pins.map((ln, k) => (k === li ? { ...ln, ...patch } : ln)),
                    }
                  : p,
              ),
            }
          : s,
      ),
    }));
  }

  function patchPlotLines(
    si: number,
    pi: number,
    lineIndices: number[],
    patch: CompositeLinePricingPatch | Partial<QuotationDraftLine>,
  ) {
    const touch = new Set(lineIndices);
    patchDraft((d) => ({
      sections: d.sections.map((s, i) =>
        i === si
          ? {
              ...s,
              plots: s.plots.map((p, j) =>
                j === pi
                  ? { ...p, pins: p.pins.map((ln, k) => (touch.has(k) ? { ...ln, ...patch } : ln)) }
                  : p,
              ),
            }
          : s,
      ),
    }));
  }

  function setAggregatedQuantity(
    pins: QuotationDraftLine[],
    lineIndices: number[],
    quantity: number,
  ): QuotationDraftLine[] {
    const qty = quantity > 0 ? quantity : 1;
    const first = lineIndices[0];
    if (first == null || !pins[first]) return pins;
    const drop = new Set(lineIndices.slice(1));
    return pins
      .map((line, index) => (index === first ? { ...line, quantity: qty } : line))
      .filter((_, index) => !drop.has(index));
  }

  function updatePlotName(si: number, pi: number, name: string) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) => (i === si ? { ...s, plots: s.plots.map((p, j) => (j === pi ? { ...p, name } : p)) } : s)),
    }));
  }

  function updateSectionName(si: number, name: string) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) => (i === si ? { ...s, name } : s)),
    }));
  }

  function beginSectionTitleEdit(sectionId: string, currentName: string) {
    setSectionTitleEditId(sectionId);
    setSectionTitleEditOriginal(currentName);
  }

  function confirmSectionTitleEdit(si: number) {
    if (!draft) return;
    const raw = draft.sections[si]?.name ?? "";
    const next = sanitizeTitleInput(raw);
    if (next !== raw) updateSectionName(si, next);
    setSectionTitleEditId(null);
    setSectionTitleEditOriginal(null);
  }

  function cancelSectionTitleEdit(si: number) {
    if (sectionTitleEditOriginal != null) updateSectionName(si, sectionTitleEditOriginal);
    setSectionTitleEditId(null);
    setSectionTitleEditOriginal(null);
  }

  function patchSectionFields(si: number, patch: Partial<QuotationDraftSection>) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) => (i === si ? { ...s, ...patch } : s)),
    }));
  }

  function toggleIncluded(si: number, included: boolean) {
    patchDraft((d) => ({
      sections: d.sections.map((s, i) => (i === si ? { ...s, included } : s)),
    }));
  }

  function toggleAllSections(included: boolean) {
    patchDraft((d) => ({
      sections: d.sections.map((s) => ({ ...s, included })),
    }));
  }

  function toggleSectionOpen(sectionId: string, open: boolean) {
    setOpenSectionIds((prev) => {
      const next = new Set(prev);
      if (open) next.add(sectionId);
      else next.delete(sectionId);
      return next;
    });
    if (!open) {
      setSectionTitleEditId((id) => (id === sectionId ? null : id));
    }
  }

  function togglePlotOpen(plotId: string, open: boolean) {
    setOpenPlotIds((prev) => {
      const next = new Set(prev);
      if (open) next.add(plotId);
      else next.delete(plotId);
      return next;
    });
  }

  function onDropSection(e: React.DragEvent, toIndex: number) {
    e.preventDefault();
    const parsed = parseDnd(e.dataTransfer.getData(DND_TYPE));
    if (!parsed || parsed.scope !== "section") return;
    patchDraft((d) => {
      const sections = reorderArray(d.sections, parsed.fromIndex, toIndex);
      return { sections };
    });
  }

  function onDropPlot(e: React.DragEvent, sectionIndex: number, toIndex: number) {
    e.preventDefault();
    const parsed = parseDnd(e.dataTransfer.getData(DND_TYPE));
    if (!parsed || parsed.scope !== "plot" || parsed.sectionIndex !== sectionIndex) return;
    patchDraft((d) => ({
      sections: d.sections.map((s, i) =>
        i === sectionIndex ? { ...s, plots: reorderArray(s.plots, parsed.fromIndex, toIndex) } : s,
      ),
    }));
  }

  function onDropLine(e: React.DragEvent, sectionIndex: number, plotIndex: number, toIndex: number) {
    e.preventDefault();
    const parsed = parseDnd(e.dataTransfer.getData(DND_TYPE));
    if (!parsed || parsed.scope !== "line") return;
    if (parsed.sectionIndex !== sectionIndex || parsed.plotIndex !== plotIndex) return;
    patchDraft((d) => ({
      sections: d.sections.map((s, si) =>
        si === sectionIndex
          ? {
              ...s,
              plots: s.plots.map((p, pi) =>
                pi === plotIndex ? { ...p, pins: reorderArray(p.pins, parsed.fromIndex, toIndex) } : p,
              ),
            }
          : s,
      ),
    }));
  }

  function onDropSectionLine(e: React.DragEvent, sectionIndex: number, toIndex: number) {
    e.preventDefault();
    const parsed = parseDnd(e.dataTransfer.getData(DND_TYPE));
    if (!parsed || parsed.scope !== "section-line") return;
    if (parsed.sectionIndex !== sectionIndex) return;
    patchDraft((d) => ({
      sections: d.sections.map((s, si) =>
        si === sectionIndex
          ? { ...s, section_pins: reorderArray(s.section_pins ?? [], parsed.fromIndex, toIndex) }
          : s,
      ),
    }));
  }

  function handleGroupPickChange(rowKey: string, g: string) {
    setRowPick((prev) => ({
      ...prev,
      [rowKey]: { ...normalizeRowPick(prev[rowKey]), groupId: g, compositeId: "", unitPrice: "" },
    }));
    if (!g) return;
    void fetchGroup(Number.parseInt(g, 10))
      .then((row) => {
        setGroupItemsByGroupId((cur) => ({ ...cur, [g]: row.items ?? [] }));
      })
      .catch(() => {
        setGroupItemsByGroupId((cur) => ({ ...cur, [g]: [] }));
      });
  }

  function addCompositeLineForKey(si: number, pi: number | null, sectionId: string, plotId: string | null) {
    if (readOnly) return;
    const key = draftCompositeRowKey(sectionId, plotId);
    const row = normalizeRowPick(rowPick[key]);
    const pickVal = row.compositeId;
    if (!pickVal) return;
    const id = Number.parseInt(pickVal, 10);
    if (!Number.isFinite(id) || id <= 0) return;
    const opts = getCompositeOptions(row.groupId);
    const picked = itemRows.find((r) => r.id === id);
    const label = picked?.name ?? opts.find((o) => o.value === pickVal)?.label ?? `Item ${id}`;
    const unit = resolveRowPickUnitPrice(itemRows, row);
    const quantity = parseRowPickQuantity(row.quantity);
    const group = resolveQuotationDraftLineGroup(row.groupId, {
      groups,
      optionLabelById: Object.fromEntries(groupOptions.filter((o) => o.value).map((o) => [o.value, o.label])),
    });
    const pricing = quotationDraftLineCatalogPricing(picked, unit);
    const newLine: QuotationDraftLine = {
      id: newQuotationDraftId("line"),
      pin_id: null,
      composite_item_id: id,
      name: label,
      quantity,
      selling_price: pricing.sellingPrice,
      cost_price: pricing.costPrice,
      markup_percentage: pricing.markupPercentage,
      default_markup: pricing.defaultMarkup,
      installation_hours: pricing.installationHours,
      is_composite: false,
      ...group,
      pin_count: 1,
    };
    if (pi === null) {
      patchDraft((d) => ({
        sections: d.sections.map((s, i) => (i === si ? { ...s, section_pins: [...(s.section_pins ?? []), newLine] } : s)),
      }));
    } else {
      patchDraft((d) => ({
        sections: d.sections.map((s, i) =>
          i === si
            ? {
                ...s,
                plots: s.plots.map((p, j) => (j === pi ? { ...p, pins: [...p.pins, newLine] } : p)),
              }
            : s,
        ),
      }));
    }
    setRowPick((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function onSectionSummaryClick(e: React.MouseEvent<HTMLElement>, sectionId: string, isOpen: boolean) {
    const el = e.target as HTMLElement;
    if (el.closest("textarea, input") || el.closest("[data-draft-row-actions]") || el.closest("[data-draft-composite-add]")) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    toggleSectionOpen(sectionId, !isOpen);
  }

  function onPlotSummaryClick(e: React.MouseEvent<HTMLElement>, plotId: string, isOpen: boolean) {
    const el = e.target as HTMLElement;
    if (el.closest("textarea, input") || el.closest("[data-draft-row-actions]") || el.closest("[data-draft-composite-add]")) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    togglePlotOpen(plotId, !isOpen);
  }

  const openCompositeScope = React.useCallback(
    (args: {
      compositeItemId: number;
      displayName: string;
      sectionLabel?: string;
      plotLabel?: string;
      pins: QuotationDraftLine[];
      lineIndices: number[];
    }) => {
      const rows = args.lineIndices
        .map((lineIndex, idx) => {
          const pin = args.pins[lineIndex];
          if (!pin) return null;
          const qty = Number.isFinite(pin.quantity) ? pin.quantity : 0;
          const unit = Number.isFinite(pin.selling_price) ? pin.selling_price : 0;
          return {
            pins_order: idx,
            pin_id: typeof pin.pin_id === "number" && Number.isFinite(pin.pin_id) ? pin.pin_id : null,
            name: quotationDraftLineDisplayName(pin),
            quantity: qty,
            selling_price: unit,
            pins_total: qty * unit,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row != null);
      const detailsKey = saveQuotationScopePinDetails({
        title: args.displayName,
        sectionLabel: args.sectionLabel,
        plotLabel: args.plotLabel,
        rows,
      });
      const backHref = buildQuotationScopeReturnHref(pathname);
      const editMatch = pathname.match(/\/quotations\/(\d+)\/edit$/);
      const detailMatch = pathname.match(/\/quotations\/(\d+)$/);
      const context = editMatch
        ? { mode: "edit" as const, quotationId: Number.parseInt(editMatch[1], 10) }
        : detailMatch
          ? { mode: "detail" as const, quotationId: Number.parseInt(detailMatch[1], 10) }
          : ({ mode: "new" as const });
      let href = buildQuotationCompositeScopeHref(context, {
        compositeItemId: args.compositeItemId,
        repeatCount: rows.length,
        sectionLabel: args.sectionLabel,
        plotLabel: args.plotLabel,
        backHref,
        quoteCategory,
      });
      if (detailsKey) {
        const sep = href.includes("?") ? "&" : "?";
        href = `${href}${sep}pinDetailsKey=${encodeURIComponent(detailsKey)}`;
      }
      onBeforeLeavePage?.();
      router.push(href);
    },
    [router, pathname, quoteCategory, onBeforeLeavePage],
  );

  const openSectionScope = React.useCallback(
    (sectionId: string) => {
      if (!draft) return;
      const backHref = buildQuotationScopeReturnHref(pathname);
      const editMatch = pathname.match(/\/quotations\/(\d+)\/edit$/);
      const detailMatch = pathname.match(/\/quotations\/(\d+)$/);
      const context = editMatch
        ? { mode: "edit" as const, quotationId: Number.parseInt(editMatch[1], 10) }
        : detailMatch
          ? { mode: "detail" as const, quotationId: Number.parseInt(detailMatch[1], 10) }
          : ({ mode: "new" as const });
      writeQuotationSectionScopeSession({
        draft,
        entryDraft: draft,
        sectionId,
        backHref,
        readOnly,
        // Only Done in the section editor sets pendingApply so Back discards edits.
        pendingApply: false,
      });
      // Persist before navigation so edit form can restore even if session consume races.
      onBeforeLeavePage?.();
      router.push(
        buildQuotationSectionScopeHref(context, {
          sectionId,
          backHref,
          quoteCategory: quoteCategory ?? undefined,
        }),
      );
    },
    [draft, pathname, readOnly, quoteCategory, onBeforeLeavePage, router],
  );

  if (!canShow) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">{t("selectProjectHint")}</p>;
  }

  if (!draft) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">{t("loadingDraft")}</p>;
  }

  const grand = draftGrandTotal(draft);
  const allIncluded = draft.sections.length > 0 && draft.sections.every((s) => s.included);

  if (sectionKindTabs) {
    const visibleSections = draft.sections.filter((s) =>
      scopeKindTab === "optional" ? s.kind === "optional" : s.kind !== "optional",
    );

    return (
      <div className="space-y-4">
        <AppTabs
          tabs={[
            { id: "primary", label: t("kindPrimary") },
            { id: "optional", label: t("kindOptional") },
          ]}
          value={scopeKindTab}
          onValueChange={(id) => setScopeKindTab(id === "optional" ? "optional" : "primary")}
          ariaLabel={t("kindTabsAria")}
          panelIdPrefix="quotation-scope-kind"
        />
        {!readOnly && allowManualLines ? (
          <div className="flex max-w-xl flex-row flex-wrap items-center gap-1.5">
            <label className="sr-only" htmlFor="draft-new-section">
              {t("newSectionLabel")}
            </label>
            <input
              id="draft-new-section"
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              onBlur={() =>
                setNewSectionName((prev) => {
                  const next = sanitizeTitleInput(prev);
                  return next !== prev ? next : prev;
                })
              }
              placeholder={t("newSectionPlaceholder")}
              className={cn(surfaceInputClassName, "min-w-0 flex-1")}
              disabled={saving}
            />
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={saving || newSectionName.trim().length === 0}
              onClick={addSection}
            >
              {t("addSection")}
            </AppButton>
          </div>
        ) : null}

        {visibleSections.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {scopeKindTab === "optional" ? t("emptyOptionalSections") : t("emptyPrimarySections")}
          </p>
        ) : (
          <ul className="space-y-2">
            {visibleSections.map((section) => {
              const si = draft.sections.findIndex((s) => s.id === section.id);
              const editingTitle = !readOnly && sectionTitleEditId === section.id;
              const scopePreview = draftSectionServicesMaterialsPreview(section, t);
              const { services: serviceLines, items: itemLines } = draftSectionGroupedLinePreviews(section);
              const hasLines = serviceLines.length > 0 || itemLines.length > 0;
              const linesExpanded = !collapsedScopePreviewIds.has(section.id);
              return (
                <li key={section.id}>
                  <div
                    className={cn(
                      "group w-full rounded-xl border-2 px-3 py-3 text-left transition",
                      "border-slate-200 bg-white hover:border-slate-300",
                      "dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600",
                    )}
                  >
                    <div className="flex w-full items-start gap-2">
                      {hasLines ? (
                        <button
                          type="button"
                          data-draft-row-actions
                          disabled={saving}
                          className="-m-1 mt-0.5 inline-flex shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          aria-expanded={linesExpanded}
                          aria-label={t("toggleRowExpand")}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setCollapsedScopePreviewIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(section.id)) next.delete(section.id);
                              else next.add(section.id);
                              return next;
                            });
                          }}
                        >
                          <ChevronDown
                            className={cn(
                              "size-4 shrink-0 transition-transform duration-200",
                              linesExpanded && "rotate-180",
                            )}
                            aria-hidden
                          />
                        </button>
                      ) : null}
                      <div
                        role={editingTitle ? undefined : "button"}
                        tabIndex={editingTitle || saving ? undefined : 0}
                        className={cn(
                          "min-w-0 flex-1 rounded-md",
                          !editingTitle && "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60",
                        )}
                        onClick={
                          editingTitle || saving
                            ? undefined
                            : (e) => {
                                const el = e.target as HTMLElement;
                                if (el.closest("[data-draft-row-actions]") || el.closest("textarea, input")) return;
                                openSectionScope(section.id);
                              }
                        }
                        onKeyDown={
                          editingTitle || saving
                            ? undefined
                            : (e) => {
                                if (e.key !== "Enter" && e.key !== " ") return;
                                const el = e.target as HTMLElement;
                                if (el.closest("[data-draft-row-actions]") || el.closest("textarea, input")) return;
                                e.preventDefault();
                                openSectionScope(section.id);
                              }
                        }
                      >
                        <div className="flex w-full items-start gap-3 px-1 py-0.5">
                          <div className="min-w-0 flex-1">
                            {editingTitle && si >= 0 ? (
                              <div className="flex min-w-0 items-center gap-1.5">
                                <DraftAutosizeTitleTextarea
                                  value={section.name}
                                  onValueChange={(v) => updateSectionName(si, v)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                      e.preventDefault();
                                      confirmSectionTitleEdit(si);
                                    }
                                    if (e.key === "Escape") {
                                      e.preventDefault();
                                      cancelSectionTitleEdit(si);
                                    }
                                  }}
                                  disabled={saving}
                                  aria-label={t("newSectionPlaceholder")}
                                  className="min-h-[2.25rem] min-w-[6rem] font-semibold"
                                  autoFocus
                                />
                                <div className="flex shrink-0 items-center gap-0.5">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                    aria-label={t("confirmRowName")}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      confirmSectionTitleEdit(si);
                                    }}
                                  >
                                    <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                    aria-label={t("cancelRowName")}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      cancelSectionTitleEdit(si);
                                    }}
                                  >
                                    <X className="size-3.5" strokeWidth={2.5} aria-hidden />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="flex min-w-0 items-center gap-1.5">
                                <span className="max-w-full truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                  {section.name?.trim() || t("newSectionPlaceholder")}
                                </span>
                                {!readOnly && si >= 0 ? (
                                  <button
                                    type="button"
                                    disabled={saving}
                                    data-draft-row-actions
                                    className={cn(
                                      "-m-0.5 shrink-0 rounded p-1 text-slate-400 transition-opacity duration-150",
                                      "opacity-0 group-hover:opacity-100 hover:text-slate-600 dark:hover:text-slate-300",
                                      "focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/80 dark:focus-visible:ring-slate-500/80",
                                    )}
                                    aria-label={t("editRowName")}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      beginSectionTitleEdit(section.id, section.name);
                                    }}
                                  >
                                    <Pencil className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                                  </button>
                                ) : null}
                              </div>
                            )}
                            {scopePreview ? (
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{scopePreview}</p>
                            ) : (
                              <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">{t("sectionEmptyPreview")}</p>
                            )}
                          </div>
                          <span className="ml-auto shrink-0 pt-0.5 tabular-nums text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {formatMoneyDisplay(draftSectionTotal(section), loc)}
                          </span>
                        </div>
                      </div>
                      {!readOnly && si >= 0 ? (
                        <div data-draft-row-actions className="shrink-0" onClick={(e) => e.stopPropagation()}>
                          <DataTableRowActionsMenu
                            menuAriaLabel={t("rowActions")}
                            items={[
                              {
                                id: "move-sec-kind",
                                label:
                                  scopeKindTab === "optional"
                                    ? t("moveToPrimary")
                                    : t("moveToOptional"),
                                icon: ArrowRightLeft,
                                onSelect: () =>
                                  moveSectionKind(
                                    si,
                                    scopeKindTab === "optional" ? "primary" : "optional",
                                  ),
                              },
                              {
                                id: "dup-sec",
                                label: t("duplicateSection"),
                                icon: Copy,
                                onSelect: () => openDuplicatePrompt({ kind: "section", si }),
                              },
                              {
                                id: "del-sec",
                                label: t("deleteSection"),
                                icon: Trash2,
                                tone: "danger",
                                onSelect: () => deleteSection(si),
                              },
                            ]}
                          />
                        </div>
                      ) : null}
                    </div>
                    {hasLines && linesExpanded ? (
                      <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                        {serviceLines.length > 0 ? (
                          <div>
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              {t("sectionServiceTab")}
                            </p>
                            <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/80 dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-950/50">
                              {serviceLines.map((line) => (
                                <li
                                  key={line.id}
                                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                                      {line.name}
                                    </p>
                                    {line.meta ? (
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {t("serviceHoursShort", { hours: line.meta })}
                                      </p>
                                    ) : null}
                                  </div>
                                  <span className="shrink-0 tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                                    {formatMoneyDisplay(line.amount, loc)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                        {itemLines.length > 0 ? (
                          <div>
                            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                              {t("sectionMaterialsTab")}
                            </p>
                            <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-slate-50/80 dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-950/50">
                              {itemLines.map((line) => (
                                <li
                                  key={line.id}
                                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                                >
                                  <p className="min-w-0 truncate font-medium text-slate-800 dark:text-slate-100">
                                    {line.name}
                                  </p>
                                  <span className="shrink-0 tabular-nums font-semibold text-slate-900 dark:text-slate-50">
                                    {formatMoneyDisplay(line.amount, loc)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <QuotationDraftQuoteTotalBar
          amount={grand}
          locale={loc}
          label={t("grandTotal")}
          hint={draft.sections.some((s) => isOptionalQuoteSection(s)) ? t("quoteTotalHint") : null}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!readOnly ? (
        <>
          <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={allIncluded}
              disabled={saving || draft.sections.length === 0}
              onChange={(e) => toggleAllSections(e.target.checked)}
            />
            <span>{t("selectAllSections")}</span>
          </label>

          {allowManualLines ? (
            <div className="flex max-w-xl flex-row flex-wrap items-center gap-1.5">
              <label className="sr-only" htmlFor="draft-new-section">
                {t("newSectionLabel")}
              </label>
              <input
                id="draft-new-section"
                value={newSectionName}
                onChange={(e) => setNewSectionName(e.target.value)}
                onBlur={() =>
                  setNewSectionName((prev) => {
                    const next = sanitizeTitleInput(prev);
                    return next !== prev ? next : prev;
                  })
                }
                placeholder={t("newSectionPlaceholder")}
                className={cn(surfaceInputClassName, "min-w-0 flex-1")}
                disabled={saving}
              />
              <AppButton type="button" variant="secondary" size="sm" disabled={saving || newSectionName.trim().length === 0} onClick={addSection}>
                {t("addSection")}
              </AppButton>
            </div>
          ) : null}
        </>
      ) : null}

      {draft.sections.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("emptySections")}</p>
      ) : (
        <ul className="space-y-3">
          {draft.sections.map((section, si) => {
            const secKey = draftCompositeRowKey(section.id, null);
            const secPick = normalizeRowPick(rowPick[secKey]);
            const secGroupId = secPick.groupId;
            const secCompositeOpts = getCompositeOptions(secGroupId);
            const secSaveDisabled =
              !secPick.compositeId ||
              secCompositeOpts.length <= 1 ||
              (Boolean(secGroupId) && groupItemsByGroupId[secGroupId] === undefined);
            const plotsPinsPreview = draftSectionPlotsPinsPreview(section, t);

            return (
            <li
              key={section.id}
              className={cn(
                "rounded-xl border-2 p-3 shadow-sm transition-colors sm:p-4",
                section.included
                  ? "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"
                  : "border-slate-200 bg-slate-50/90 opacity-90 dark:border-slate-700",
              )}
              onDragOver={
                readOnly
                  ? undefined
                  : (e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                    }
              }
              onDrop={readOnly ? undefined : (e) => onDropSection(e, si)}
            >
              <details open={openSectionIds.has(section.id)}>
                <summary
                  aria-expanded={openSectionIds.has(section.id)}
                  className="list-none cursor-pointer select-none"
                  onClick={(e) => onSectionSummaryClick(e, section.id, openSectionIds.has(section.id))}
                  onKeyDown={(e) =>
                    draftSummaryKeyToggle(e, openSectionIds.has(section.id), (next) =>
                      toggleSectionOpen(section.id, next),
                    )
                  }
                >
                  <div
                    className="flex flex-wrap items-center gap-x-2 gap-y-2"
                    draggable={!saving && !readOnly}
                    onDragStart={
                      readOnly
                        ? undefined
                        : (e) => {
                            const el = e.target as HTMLElement;
                            if (el.closest("textarea, input")) {
                              e.preventDefault();
                              return;
                            }
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData(DND_TYPE, JSON.stringify({ scope: "section", fromIndex: si } satisfies DndPayload));
                          }
                    }
                  >
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        className="-m-1 inline-flex shrink-0 rounded p-1 text-slate-400"
                        aria-label={t("toggleRowExpand")}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleSectionOpen(section.id, !openSectionIds.has(section.id));
                        }}
                      >
                        <ChevronDown
                          className={cn(
                            "size-4 shrink-0 transition-transform duration-200",
                            openSectionIds.has(section.id) && "rotate-180",
                          )}
                          aria-hidden
                        />
                      </button>
                      <input
                        type="checkbox"
                        className="size-4 shrink-0 rounded border-slate-300"
                        checked={section.included}
                        disabled={saving || readOnly}
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onChange={(e) => toggleIncluded(si, e.target.checked)}
                        aria-label={t("includeSection")}
                      />
                    </div>
                    {readOnly ? (
                      <>
                        <div className="min-w-0 flex-1 px-0.5 py-1 text-left">
                          <div className="min-h-[1.5rem] text-base font-semibold leading-snug break-words text-slate-900 dark:text-slate-100">
                            {section.name?.trim() || t("newSectionPlaceholder")}
                          </div>
                          {plotsPinsPreview ? (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{plotsPinsPreview}</p>
                          ) : null}
                        </div>
                        <div className="ml-auto flex shrink-0 items-center gap-2">
                          <span className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                            {formatMoneyDisplay(draftSectionTotal(section), loc)}
                          </span>
                        </div>
                      </>
                    ) : openSectionIds.has(section.id) && sectionTitleEditId === section.id ? (
                      <div className="flex min-w-0 items-center gap-1.5">
                        <DraftAutosizeTitleTextarea
                          value={section.name}
                          onValueChange={(v) => updateSectionName(si, v)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              confirmSectionTitleEdit(si);
                            }
                            if (e.key === "Escape") {
                              e.preventDefault();
                              cancelSectionTitleEdit(si);
                            }
                          }}
                          disabled={saving}
                          aria-label={t("newSectionPlaceholder")}
                          className="min-h-[2.25rem] min-w-[6rem] font-semibold"
                          autoFocus
                        />
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            disabled={saving}
                            className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            aria-label={t("confirmRowName")}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              confirmSectionTitleEdit(si);
                            }}
                          >
                            <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label={t("cancelRowName")}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              cancelSectionTitleEdit(si);
                            }}
                          >
                            <X className="size-3.5" strokeWidth={2.5} aria-hidden />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="group/draftSecTitle min-w-0 flex-1">
                        <div className="flex items-start justify-start gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            className={cn(
                              inlineEditClassName,
                              "min-h-[1.5rem] w-fit min-w-0 max-w-full cursor-pointer rounded-md px-0.5 py-1 text-left font-semibold leading-snug break-words",
                              "text-slate-900 dark:text-slate-100",
                            )}
                            aria-label={t("toggleRowExpand")}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleSectionOpen(section.id, !openSectionIds.has(section.id));
                            }}
                          >
                            {section.name?.trim() || t("newSectionPlaceholder")}
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            className={cn(
                              "-m-0.5 mt-0.5 shrink-0 rounded p-1 text-slate-400 transition-opacity duration-150",
                              "opacity-0 group-hover/draftSecTitle:opacity-100 hover:text-slate-600 dark:hover:text-slate-300",
                              "focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/80 dark:focus-visible:ring-slate-500/80",
                            )}
                            aria-label={t("editRowName")}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleSectionOpen(section.id, true);
                              beginSectionTitleEdit(section.id, section.name);
                            }}
                          >
                            <Pencil className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                          </button>
                        </div>
                        {plotsPinsPreview ? (
                          <p className="px-0.5 text-xs text-slate-500 dark:text-slate-400">{plotsPinsPreview}</p>
                        ) : null}
                      </div>
                    )}
                    {!readOnly ? (
                      <div className="ml-auto flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          className={cn(
                            inlineEditClassName,
                            "cursor-pointer text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100",
                          )}
                          aria-label={t("toggleRowExpand")}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            toggleSectionOpen(section.id, !openSectionIds.has(section.id));
                          }}
                        >
                          {formatMoneyDisplay(draftSectionTotal(section), loc)}
                        </button>
                        <div data-draft-row-actions className="shrink-0">
                          <DataTableRowActionsMenu
                            menuAriaLabel={t("rowActions")}
                            items={[
                              {
                                id: "dup-sec",
                                label: t("duplicateSection"),
                                icon: Copy,
                                onSelect: () => openDuplicatePrompt({ kind: "section", si }),
                              },
                              {
                                id: "del-sec",
                                label: t("deleteSection"),
                                icon: Trash2,
                                tone: "danger",
                                onSelect: () => deleteSection(si),
                              },
                            ]}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </summary>

                <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50/40 p-3 dark:border-slate-700 dark:bg-slate-950/25">
                  {!readOnly && allowManualLines ? (
                    <DraftCompositeAddRow
                      idPrefix={`${compositeFormId}-s-${section.id}`}
                      saving={saving}
                      groupOptions={groupOptions}
                      compositeOptions={secCompositeOpts}
                      groupId={secGroupId}
                      compositeId={secPick.compositeId}
                      quantity={secPick.quantity}
                      unitPrice={secPick.unitPrice}
                      onGroupChange={(g) => handleGroupPickChange(secKey, g)}
                      onCompositeChange={(c) =>
                        setRowPick((prev) => {
                          const cur = normalizeRowPick(prev[secKey]);
                          return { ...prev, [secKey]: withPickedItemUnitPrice(itemRows, cur, c) };
                        })
                      }
                      onQuantityChange={(q) =>
                        setRowPick((prev) => {
                          const cur = normalizeRowPick(prev[secKey]);
                          return { ...prev, [secKey]: { ...cur, quantity: q } };
                        })
                      }
                      onUnitPriceChange={(v) =>
                        setRowPick((prev) => {
                          const cur = normalizeRowPick(prev[secKey]);
                          return { ...prev, [secKey]: { ...cur, unitPrice: v } };
                        })
                      }
                      onSave={() => addCompositeLineForKey(si, null, section.id, null)}
                      saveDisabled={secSaveDisabled}
                      showNoItemsMessage={itemRows.length === 0}
                      saveLabel={t("saveComposite")}
                    />
                  ) : null}
                  <QuotationDraftCompositeLines
                    hideWhenEmpty
                    pins={section.section_pins ?? []}
                    saving={saving}
                    locale={loc}
                    labels={compositeLineLabels}
                    onDuplicateLine={(li) => openDuplicatePrompt({ kind: "section-line", si, li })}
                    onRemoveLines={(indices) => removeSectionCompositeLines(si, indices)}
                    onQuantityChange={(lineIndices, quantity) => {
                      patchDraft((d) => ({
                        sections: d.sections.map((s, i) =>
                          i === si
                            ? {
                                ...s,
                                section_pins: setAggregatedQuantity(s.section_pins ?? [], lineIndices, quantity),
                              }
                            : s,
                        ),
                      }));
                    }}
                    onPricingChange={(lineIndices, patch) => patchSectionLines(si, lineIndices, patch)}
                    onCompositeClick={({ compositeItemId, displayName, lineIndices }) => {
                      const fallbackCompositeId = lineIndices
                        .map((lineIndex) => section.section_pins?.[lineIndex]?.composite_item_id ?? null)
                        .find((id): id is number => typeof id === "number" && Number.isFinite(id) && id > 0);
                      const targetCompositeId = compositeItemId ?? fallbackCompositeId;
                      if (!targetCompositeId) return;
                      openCompositeScope({
                        compositeItemId: targetCompositeId,
                        displayName,
                        sectionLabel: section.name,
                        pins: section.section_pins ?? [],
                        lineIndices,
                      });
                    }}
                    readOnly={readOnly}
                  />

                  {section.plots.length > 0 ? (
                    <ul className="space-y-2">
                      {section.plots.map((plot, pi) => {
                        const plotKey = draftCompositeRowKey(section.id, plot.id);
                        const plotPick = normalizeRowPick(rowPick[plotKey]);
                        const plotGroupId = plotPick.groupId;
                        const plotCompositeOpts = getCompositeOptions(plotGroupId);
                        const plotSaveDisabled =
                          !plotPick.compositeId ||
                          plotCompositeOpts.length <= 1 ||
                          (Boolean(plotGroupId) && groupItemsByGroupId[plotGroupId] === undefined);

                        return (
                        <PlotBlock
                          key={plot.id}
                          plot={plot}
                          saving={saving}
                          locale={loc}
                          isOpen={openPlotIds.has(plot.id)}
                          onToggleOpen={(open) => togglePlotOpen(plot.id, open)}
                          onPlotName={(name) => updatePlotName(si, pi, name)}
                          addCompositeToolbar={
                            readOnly || !allowManualLines ? null : (
                            <DraftCompositeAddRow
                              idPrefix={`${compositeFormId}-p-${section.id}-${plot.id}`}
                              saving={saving}
                              groupOptions={groupOptions}
                              compositeOptions={plotCompositeOpts}
                              groupId={plotGroupId}
                              compositeId={plotPick.compositeId}
                              quantity={plotPick.quantity}
                              unitPrice={plotPick.unitPrice}
                              onGroupChange={(g) => handleGroupPickChange(plotKey, g)}
                              onCompositeChange={(c) =>
                                setRowPick((prev) => {
                                  const cur = normalizeRowPick(prev[plotKey]);
                                  return { ...prev, [plotKey]: withPickedItemUnitPrice(itemRows, cur, c) };
                                })
                              }
                              onQuantityChange={(q) =>
                                setRowPick((prev) => {
                                  const cur = normalizeRowPick(prev[plotKey]);
                                  return { ...prev, [plotKey]: { ...cur, quantity: q } };
                                })
                              }
                              onUnitPriceChange={(v) =>
                                setRowPick((prev) => {
                                  const cur = normalizeRowPick(prev[plotKey]);
                                  return { ...prev, [plotKey]: { ...cur, unitPrice: v } };
                                })
                              }
                              onSave={() => addCompositeLineForKey(si, pi, section.id, plot.id)}
                              saveDisabled={plotSaveDisabled}
                              showNoItemsMessage={itemRows.length === 0}
                              {...bindQuickCreateToRow(plotKey)}
                              saveLabel={t("saveComposite")}
                            />
                            )
                          }
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData(
                              DND_TYPE,
                              JSON.stringify({ scope: "plot", sectionIndex: si, fromIndex: pi } satisfies DndPayload),
                            );
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.dataTransfer.dropEffect = "move";
                          }}
                          onDrop={(e) => onDropPlot(e, si, pi)}
                          onDuplicatePlot={() => openDuplicatePrompt({ kind: "plot", si, pi })}
                          onRemovePlot={() => removePlot(si, pi)}
                          compositeLineLabels={compositeLineLabels}
                          onDuplicateLine={(li) => openDuplicatePrompt({ kind: "line", si, pi, li })}
                          onRemoveLines={(indices) => removePlotCompositeLines(si, pi, indices)}
                          onQuantityChange={(lineIndices, quantity) => {
                            patchDraft((d) => ({
                              sections: d.sections.map((s, i) =>
                                i === si
                                  ? {
                                      ...s,
                                      plots: s.plots.map((p, j) =>
                                        j === pi
                                          ? { ...p, pins: setAggregatedQuantity(p.pins, lineIndices, quantity) }
                                          : p,
                                      ),
                                    }
                                  : s,
                              ),
                            }));
                          }}
                          onPricingChange={(lineIndices, patch) => patchPlotLines(si, pi, lineIndices, patch)}
                          onCompositeClick={({ compositeItemId, displayName, lineIndices }) => {
                            const fallbackCompositeId = lineIndices
                              .map((lineIndex) => plot.pins?.[lineIndex]?.composite_item_id ?? null)
                              .find((id): id is number => typeof id === "number" && Number.isFinite(id) && id > 0);
                            const targetCompositeId = compositeItemId ?? fallbackCompositeId;
                            if (!targetCompositeId) return;
                            openCompositeScope({
                              compositeItemId: targetCompositeId,
                              displayName,
                              sectionLabel: section.name,
                              plotLabel: plot.name,
                              pins: plot.pins,
                              lineIndices,
                            });
                          }}
                          onSummaryClick={(e) => onPlotSummaryClick(e, plot.id, openPlotIds.has(plot.id))}
                          readOnly={readOnly}
                        />
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              </details>
            </li>
            );
          })}
        </ul>
      )}

      <QuotationDraftQuoteTotalBar
        amount={grand}
        locale={loc}
        label={t("grandTotal")}
        hint={draft.sections.some((s) => isOptionalQuoteSection(s)) ? t("quoteTotalHint") : null}
      />

      <AppModal
        open={!readOnly && duplicatePrompt !== null}
        onClose={closeDuplicatePrompt}
        title={t("duplicateCountTitle")}
        description={t("duplicateCountDescription")}
        size="sm"
        closeOnBackdrop={!saving}
        isBusy={saving}
        footer={
          <>
            <AppButton type="button" variant="secondary" size="sm" disabled={saving} onClick={closeDuplicatePrompt}>
              {t("cancel")}
            </AppButton>
            <AppButton type="button" variant="primary" size="sm" disabled={saving} onClick={confirmDuplicatePrompt}>
              {t("duplicateCountConfirm")}
            </AppButton>
          </>
        }
      >
        <FieldGroup label={t("duplicateCountLabel")} htmlFor={duplicateCountFieldId}>
          <NumericInput
            id={duplicateCountFieldId}
            integer
            value={duplicateCountInput}
            onChange={(next) => {
              setDuplicateCountInput(next);
              setDuplicateCountError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                confirmDuplicatePrompt();
              }
            }}
            className="w-full max-w-[10rem]"
            disabled={saving}
            autoFocus
            invalid={duplicateCountError != null}
          />
          <FieldErrorText>{duplicateCountError}</FieldErrorText>
        </FieldGroup>
      </AppModal>
    </div>
  );
}

type PlotBlockProps = {
  plot: QuotationDraftPlot;
  saving: boolean;
  locale: string;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  onPlotName: (name: string) => void;
  /** Permanent row: group + composite + Save (hidden when `readOnly` or null). */
  addCompositeToolbar: React.ReactNode;
  onDragStart: (e: React.DragEvent) => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onDuplicatePlot: () => void;
  onRemovePlot: () => void;
  compositeLineLabels: CompositeLineLabels;
  onDuplicateLine: (li: number) => void;
  onRemoveLines: (lineIndices: number[]) => void;
  onQuantityChange?: (lineIndices: number[], quantity: number) => void;
  onPricingChange?: (lineIndices: number[], patch: CompositeLinePricingPatch) => void;
  onCompositeClick?: (args: {
    compositeItemId: number;
    repeatCount: number;
    displayName: string;
    lineIndices: number[];
  }) => void;
  onSummaryClick: (e: React.MouseEvent<HTMLElement>) => void;
  readOnly?: boolean;
};

function PlotBlock({
  plot,
  saving,
  locale,
  isOpen,
  onToggleOpen,
  onPlotName,
  addCompositeToolbar,
  onDragStart,
  onDragOver,
  onDrop,
  onDuplicatePlot,
  onRemovePlot,
  compositeLineLabels,
  onDuplicateLine,
  onRemoveLines,
  onQuantityChange,
  onPricingChange,
  onCompositeClick,
  onSummaryClick,
  readOnly = false,
}: PlotBlockProps) {
  const t = useTranslations("Dashboard.quotations.draft");
  const plotTotal = draftPlotTotal(plot);
  const [plotTitleEdit, setPlotTitleEdit] = React.useState(false);
  const [plotTitleEditOriginal, setPlotTitleEditOriginal] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      setPlotTitleEdit(false);
      setPlotTitleEditOriginal(null);
    }
  }, [isOpen]);

  function confirmPlotTitleEdit() {
    const raw = plot.name;
    const next = sanitizeTitleInput(raw);
    if (next !== raw) onPlotName(next);
    setPlotTitleEdit(false);
    setPlotTitleEditOriginal(null);
  }

  function cancelPlotTitleEdit() {
    if (plotTitleEditOriginal != null) onPlotName(plotTitleEditOriginal);
    setPlotTitleEdit(false);
    setPlotTitleEditOriginal(null);
  }

  return (
    <li
      className="rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-900/50"
      onDragOver={readOnly ? undefined : onDragOver}
      onDrop={readOnly ? undefined : onDrop}
    >
      <details open={isOpen}>
        <summary
          aria-expanded={isOpen}
          className="list-none cursor-pointer select-none"
          onClick={onSummaryClick}
          onKeyDown={(e) => draftSummaryKeyToggle(e, isOpen, onToggleOpen)}
        >
          <div className="border-b border-slate-200 px-2 py-2 dark:border-slate-600">
            <div
              className="flex flex-wrap items-center gap-x-2 gap-y-2"
              draggable={!saving && !readOnly}
              onDragStart={
                readOnly
                  ? undefined
                  : (e) => {
                      const el = e.target as HTMLElement;
                      if (el.closest("textarea, input")) {
                        e.preventDefault();
                        return;
                      }
                      onDragStart(e);
                    }
              }
            >
              <button
                type="button"
                disabled={saving}
                className="-m-1 inline-flex shrink-0 rounded p-1 text-slate-400"
                aria-label={t("toggleRowExpand")}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onToggleOpen(!isOpen);
                }}
              >
                <ChevronDown
                  className={cn("size-4 shrink-0 transition-transform duration-200", isOpen && "rotate-180")}
                  aria-hidden
                />
              </button>
              {readOnly ? (
                <>
                  <div className="min-h-[2rem] min-w-0 flex-1 px-0.5 py-1 text-left text-sm font-medium leading-snug break-words text-slate-800 dark:text-slate-100">
                    {plot.name?.trim() || t("newPlotPlaceholder")}
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                      {formatMoneyDisplay(plotTotal, locale)}
                    </span>
                  </div>
                </>
              ) : isOpen && plotTitleEdit ? (
                <div className="flex min-w-0 items-center gap-1.5">
                  <DraftAutosizeTitleTextarea
                    value={plot.name}
                    onValueChange={onPlotName}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        confirmPlotTitleEdit();
                      }
                      if (e.key === "Escape") {
                        e.preventDefault();
                        cancelPlotTitleEdit();
                      }
                    }}
                    disabled={saving}
                    aria-label={t("newPlotPlaceholder")}
                    className="min-h-[2rem] min-w-[6rem] font-medium"
                    autoFocus
                  />
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={saving}
                      className="rounded p-1 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                      aria-label={t("confirmRowName")}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        confirmPlotTitleEdit();
                      }}
                    >
                      <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      aria-label={t("cancelRowName")}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        cancelPlotTitleEdit();
                      }}
                    >
                      <X className="size-3.5" strokeWidth={2.5} aria-hidden />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="group/draftPlotTitle flex min-w-0 flex-1 items-start justify-start gap-1.5">
                  <button
                    type="button"
                    disabled={saving}
                    className={cn(
                      inlineEditClassName,
                      "min-h-[2rem] w-fit min-w-0 max-w-full cursor-pointer rounded-md px-0.5 py-1 text-left font-medium leading-snug break-words",
                      "text-slate-800 dark:text-slate-100",
                    )}
                    aria-label={t("toggleRowExpand")}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onToggleOpen(!isOpen);
                    }}
                  >
                    {plot.name?.trim() || t("newPlotPlaceholder")}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    className={cn(
                      "-m-0.5 mt-0.5 shrink-0 rounded p-1 text-slate-400 transition-opacity duration-150",
                      "opacity-0 group-hover/draftPlotTitle:opacity-100 hover:text-slate-600 dark:hover:text-slate-300",
                      "focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/80 dark:focus-visible:ring-slate-500/80",
                    )}
                    aria-label={t("editRowName")}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onToggleOpen(true);
                      setPlotTitleEditOriginal(plot.name);
                      setPlotTitleEdit(true);
                    }}
                  >
                    <Pencil className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                  </button>
                </div>
              )}
              {!readOnly ? (
              <div className="ml-auto flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={saving}
                  className={cn(
                    inlineEditClassName,
                    "cursor-pointer text-xs tabular-nums text-slate-600 dark:text-slate-300",
                  )}
                  aria-label={t("toggleRowExpand")}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleOpen(!isOpen);
                  }}
                >
                  {formatMoneyDisplay(plotTotal, locale)}
                </button>
                <div data-draft-row-actions className="shrink-0">
                  <DataTableRowActionsMenu
                    menuAriaLabel={t("rowActions")}
                    items={[
                      {
                        id: "dup-plot",
                        label: t("duplicatePlot"),
                        icon: Copy,
                        onSelect: onDuplicatePlot,
                      },
                      {
                        id: "del-plot",
                        label: t("removePlot"),
                        icon: Trash2,
                        tone: "danger",
                        onSelect: onRemovePlot,
                      },
                    ]}
                  />
                </div>
              </div>
              ) : null}
            </div>
          </div>
        </summary>

        <div className="m-2 space-y-3">
          {!readOnly && addCompositeToolbar ? (
            <div className="flex w-full min-w-0 flex-wrap items-center justify-start gap-2">{addCompositeToolbar}</div>
          ) : null}
          <QuotationDraftCompositeLines
            pins={plot.pins}
            saving={saving}
            locale={locale}
            emptyHint={t("emptyLines")}
            labels={compositeLineLabels}
            onDuplicateLine={onDuplicateLine}
            onRemoveLines={onRemoveLines}
            onQuantityChange={onQuantityChange}
            onPricingChange={onPricingChange}
            onCompositeClick={onCompositeClick}
            readOnly={readOnly}
          />
        </div>
      </details>
    </li>
  );
}
