"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useFormBackUrl } from "@/shared/hooks/use-entity-detail-back";
import { createGroup, fetchGroup, fetchGroupsPage, updateGroup } from "@/features/groups/api/group.api";
import {
  validateGroupCompositeRows,
  normalizeGroupAbbreviation,
  GROUP_ABBREVIATION_MAX_LENGTH,
  type GroupCompositeRowError,
} from "@/features/groups/utils/group-composite-rows.util";
import { fetchItem, fetchItemsPage } from "@/features/items/api/item.api";
import { CompositeLabourPriceCells } from "@/features/composite-items/components/composite-part-cells";
import { parseItemNumber } from "@/features/items/utils/item-pricing.util";
import { ItemSourceSearch } from "@/features/items/components/item-source-search";
import type { Item } from "@/features/items/types/item.types";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import {
  DuplicateEntryFieldError,
  getApiFieldErrorMap,
  useDuplicateEntryConflict,
} from "@/shared/form";
import { markApiErrorToasted } from "@/core/errors/api-error-toast.util";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import { routes } from "@/shared/config/routes";
import { useQuickCreate } from "@/shared/hooks/use-quick-create";
import { useQuickCreateReturn } from "@/shared/hooks/use-quick-create-return";
import { clearQuickCreateFormDraft } from "@/shared/utils/quick-create-form-draft.util";
import {
  QUICK_CREATE_SELECT_TARGET_PARAM,
  hrefAfterEntityCreate,
} from "@/shared/utils/quick-create-navigation.util";
import { checkmarkOptionsExcludingUsed } from "@/shared/utils/checkmark-options-excluding.util";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
import { cn } from "@/core/utils/http.util";
import type { GroupCreatePayload } from "@/features/groups/types/group.types";
import {
  buildGroupParentPayload,
  isSelectableParentGroup,
  resolveParentGroupId,
} from "@/features/groups/utils/group-parent-payload.util";
import {
  AppButton,
  CheckmarkSelect,
  type CheckmarkSelectOption,
  FieldGroup,
  FormFieldRow,
  fieldErrorTextClassName,
  LineItemsAddBar,
  LineItemsAddButton,
  LineItemsCard,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
  SurfaceShell,
  surfaceInputClassName,
  dashboardPageSurfaceClassName,
} from "@/shared/ui";

type Props = {
  mode: "create" | "edit";
  groupId?: number;
};

type RowKind = "parts" | "labour";

type CompositeRow = { id: string; item: string; abbreviation: string; kind?: RowKind };

function nextRowId(): string {
  return `group-comp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function GroupFormScreen({ mode, groupId }: Props) {
  const t = useTranslations("Dashboard.groups");
  const tModal = useTranslations("Dashboard.groups.modal");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const safeBack = useFormBackUrl("groups", routes.dashboard.groups);
  const isEdit = mode === "edit";
  const pendingCompositeRowRef = React.useRef<string | null>(null);

  const nameId = React.useId();
  const descriptionId = React.useId();
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [parent, setParent] = React.useState("");
  const [rows, setRows] = React.useState<CompositeRow[]>([{ id: nextRowId(), item: "", abbreviation: "" }]);
  const [compositeOptions, setCompositeOptions] = React.useState<Item[]>([]);
  const [groupOptions, setGroupOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const [compositeLoadError, setCompositeLoadError] = React.useState<string | null>(null);
  const [parentLoadError, setParentLoadError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [nameTouched, setNameTouched] = React.useState(false);
  const [rowErrors, setRowErrors] = React.useState<Record<string, GroupCompositeRowError>>({});
  const [loadingExisting, setLoadingExisting] = React.useState(isEdit);
  const [screenError, setScreenError] = React.useState<string | null>(null);
  const [serverErrors, setServerErrors] = React.useState<{ name?: string }>({});

  const nameInvalid = (nameTouched && name.trim().length === 0) || Boolean(serverErrors.name);
  const nameError =
    nameTouched && name.trim().length === 0 ? tModal("nameError") : serverErrors.name;
  const [partTab, setPartTab] = React.useState<RowKind>("parts");
  const optionById = React.useMemo(
    () => new Map(compositeOptions.map((opt) => [String(opt.id), opt])),
    [compositeOptions],
  );
  const rowKind = React.useCallback(
    (row: CompositeRow): RowKind => {
      const it = optionById.get(row.item);
      if (it) return it.item_type === "service" ? "labour" : "parts";
      return row.kind ?? "parts";
    },
    [optionById],
  );
  const partsSelectOptions = React.useMemo<CheckmarkSelectOption[]>(
    () =>
      compositeOptions
        .filter((opt) => opt.item_type !== "service")
        .map((opt) => ({ value: String(opt.id), label: opt.name })),
    [compositeOptions],
  );
  const labourSelectOptions = React.useMemo<CheckmarkSelectOption[]>(
    () =>
      compositeOptions
        .filter((opt) => opt.item_type === "service")
        .map((opt) => ({ value: String(opt.id), label: opt.name })),
    [compositeOptions],
  );
  const parentSelectOptions = React.useMemo(() => {
    const excludeId = isEdit && groupId ? groupId : undefined;
    return groupOptions.filter((opt) => {
      if (excludeId != null && opt.value === String(excludeId)) return false;
      return true;
    });
  }, [groupOptions, groupId, isEdit]);

  const draftReturnTo = React.useMemo(() => {
    const qs = searchParams.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  const getFormDraft = React.useCallback(
    () => ({ name, description, parent, rows }),
    [name, description, parent, rows],
  );

  const restoreFormDraft = React.useCallback((draft: unknown) => {
    const saved = draft as { name?: string; description?: string; parent?: string; rows?: CompositeRow[] };
    if (typeof saved.name === "string") setName(saved.name);
    if (typeof saved.description === "string") setDescription(saved.description);
    if (typeof saved.parent === "string") setParent(saved.parent);
    if (Array.isArray(saved.rows) && saved.rows.length > 0) setRows(saved.rows);
  }, []);

  const reloadComposites = React.useCallback(async () => {
    setCompositeLoadError(null);
    try {
      const { items } = await fetchItemsPage(1, 20, { isActive: true, dropdown: true });
      setCompositeOptions(items);
    } catch {
      setCompositeLoadError(tModal("compositeLoadError"));
    }
  }, [tModal]);

  const compositeQuickCreate = useQuickCreate({
    kind: "composite-item",
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });

  useQuickCreateReturn({
    restoreFormDraft: !isEdit ? restoreFormDraft : undefined,
    onReloadOptions: reloadComposites,
    onApplySelect: ({ selectTarget, selectId }) => {
      if (selectTarget !== "composite-item") return;
      const rowId = pendingCompositeRowRef.current;
      if (rowId) {
        setRows((prev) => prev.map((x) => (x.id === rowId ? { ...x, item: selectId } : x)));
      } else {
        setRows((prev) => {
          const emptyIdx = prev.findIndex((r) => !r.item.trim());
          if (emptyIdx >= 0) {
            return prev.map((x, i) => (i === emptyIdx ? { ...x, item: selectId } : x));
          }
          return [...prev, { id: nextRowId(), item: selectId, abbreviation: "" }];
        });
      }
      pendingCompositeRowRef.current = null;
    },
  });

  const compositeOptionsForRow = React.useCallback(
    (rowId: string, kind: RowKind) =>
      checkmarkOptionsExcludingUsed(
        kind === "labour" ? labourSelectOptions : partsSelectOptions,
        rows.filter((r) => r.id !== rowId).map((r) => r.item),
        rows.find((r) => r.id === rowId)?.item ?? "",
      ),
    [partsSelectOptions, labourSelectOptions, rows],
  );

  const partsRows = React.useMemo(() => rows.filter((r) => rowKind(r) === "parts"), [rows, rowKind]);
  const labourRows = React.useMemo(() => rows.filter((r) => rowKind(r) === "labour"), [rows, rowKind]);
  const activeRows = partTab === "labour" ? labourRows : partsRows;

  React.useEffect(() => {
    if (activeRows.length > 0) return;
    setRows((prev) => [...prev, { id: nextRowId(), item: "", abbreviation: "", kind: partTab }]);
  }, [activeRows.length, partTab]);

  const detailedItemIdsRef = React.useRef<Set<number>>(new Set());
  React.useEffect(() => {
    for (const r of rows) {
      const id = Number(r.item);
      if (!Number.isFinite(id) || id <= 0 || detailedItemIdsRef.current.has(id)) continue;
      detailedItemIdsRef.current.add(id);
      void fetchItem(id)
        .then((full) => {
          setCompositeOptions((prev) => {
            const idx = prev.findIndex((o) => o.id === full.id);
            if (idx < 0) return [...prev, full];
            const next = [...prev];
            next[idx] = { ...next[idx], ...full };
            return next;
          });
        })
        .catch(() => {
          // Keep dropdown data when detail fetch fails.
        });
    }
  }, [rows]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setCompositeLoadError(null);
      setParentLoadError(null);
      const [itemsResult, groupsResult] = await Promise.allSettled([
        fetchItemsPage(1, 20, { isActive: true, dropdown: true }),
        fetchGroupsPage(1, 20, { dropdown: true }),
      ]);
      if (cancelled) return;
      if (itemsResult.status === "fulfilled") {
        setCompositeOptions(itemsResult.value.items);
      } else {
        setCompositeLoadError(tModal("compositeLoadError"));
      }
      if (groupsResult.status === "fulfilled") {
        setGroupOptions(
          groupsResult.value.items
            .filter((g) => isSelectableParentGroup(g, isEdit ? groupId : undefined))
            .map((g) => ({ value: String(g.id), label: g.name })),
        );
      } else {
        setParentLoadError(tModal("parentLoadError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [groupId, isEdit, tModal]);

  React.useEffect(() => {
    if (!isEdit || !groupId) return;
    let cancelled = false;
    (async () => {
      setLoadingExisting(true);
      setScreenError(null);
      try {
        const group = await fetchGroup(groupId);
        if (!cancelled) {
          setName(group.name ?? "");
          setDescription(group.description ?? "");
          setParent(resolveParentGroupId(group.parent));
          const nextRows =
            group.items && group.items.length > 0
              ? group.items.map((entry) => ({
                  id: nextRowId(),
                  item: String(entry.item),
                  abbreviation: entry.abbreviation ?? "",
                }))
              : [{ id: nextRowId(), item: "", abbreviation: "" }];
          setRows(nextRows);
          setNameTouched(false);
        }
      } catch {
        if (!cancelled) setScreenError(t("detailLoadError"));
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [groupId, isEdit, t]);

  const pickedItemIds = React.useMemo(
    () => new Set(rows.map((r) => Number(r.item)).filter((n) => Number.isFinite(n) && n > 0)),
    [rows],
  );

  function normalizeRows(next: CompositeRow[]): CompositeRow[] {
    return next.length > 0 ? next : [{ id: nextRowId(), item: "", abbreviation: "", kind: partTab }];
  }

  function clearRowError(rowId: string, field: keyof GroupCompositeRowError) {
    setRowErrors((prev) => {
      const current = prev[rowId];
      if (!current?.[field]) return prev;
      const next = { ...current, [field]: undefined };
      if (!next.item && !next.abbreviation) {
        const { [rowId]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [rowId]: next };
    });
  }

  const duplicate = useDuplicateEntryConflict({
    getDetailHref: (existingId) => `${routes.dashboard.groups}/${existingId}`,
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setNameTouched(true);
    setServerErrors({});
    if (!name.trim()) return;

    const { items: compositeItems, errors } = validateGroupCompositeRows(rows, {
      compositeItemRequired: tModal("compositeItemRequired"),
      abbreviationRequired: tModal("abbreviationRequired"),
      abbreviationMaxLength: tModal("abbreviationMaxLength"),
      duplicateCompositeItem: tModal("duplicateCompositeItemError"),
    });
    setRowErrors(errors);
    if (compositeItems == null) return;

    setSubmitting(true);
    try {
      const saved =
        isEdit && groupId
          ? await updateGroup(groupId, {
              name: name.trim(),
              description: description.trim(),
              items: compositeItems,
              ...buildGroupParentPayload(parent, "update"),
            })
          : await createGroup({
              name: name.trim(),
              ...(description.trim() ? { description: description.trim() } : {}),
              items: compositeItems,
              ...buildGroupParentPayload(parent, "create"),
            } satisfies GroupCreatePayload);
      toastSuccess(isEdit ? tModal("updatedToast") : tModal("createdToast"));
      duplicate.clear();
      if (!isEdit) clearQuickCreateFormDraft(draftReturnTo);
      router.replace(
        hrefAfterEntityCreate({
          createdId: saved.id,
          selectTarget: isEdit ? null : searchParams.get(QUICK_CREATE_SELECT_TARGET_PARAM),
          backHref: safeBack,
          listPath: routes.dashboard.groups,
        }),
      );
    } catch (error) {
      if (!isEdit) duplicate.capture(error);
      const fieldErrors = getApiFieldErrorMap(error);
      if (fieldErrors.name) {
        setServerErrors({ name: fieldErrors.name });
        markApiErrorToasted(error);
      } else {
        toastApiError(error, t("loadError"));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="pb-12">
      <DetailPageHeader
        title={isEdit ? t("page.editTitle") : t("page.createTitle")}
        backHref={safeBack}
        backAriaLabel={t("detail.backAria")}
        subtitle={isEdit ? t("page.editSubtitle") : t("page.createSubtitle")}
        actions={
          <div className="flex items-center gap-2">
            <AppButton type="button" variant="secondary" size="sm" disabled={submitting} onClick={() => router.push(safeBack ?? routes.dashboard.groups)}>
              {tModal("cancel")}
            </AppButton>
            <AppButton type="submit" form="group-form-screen" variant="primary" size="sm" loading={submitting}>
              {isEdit ? tModal("saveChanges") : tModal("save")}
            </AppButton>
          </div>
        }
      />
      <SurfaceShell className={dashboardPageSurfaceClassName()}>
        {loadingExisting ? (
          <div className="space-y-3 p-4 sm:p-6">
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : screenError ? (
          <div className="space-y-4 p-4 sm:p-6">
            <p className="text-sm text-red-600 dark:text-red-400">{screenError}</p>
          </div>
        ) : (
          <form id="group-form-screen" className="dashboard-form-body" onSubmit={(e) => void submit(e)}>
            <FormFieldRow cols="2" from="md">
              <FieldGroup label={tModal("name")} htmlFor={nameId} required>
                <input
                  id={nameId}
                  type="text"
                  autoComplete="off"
                  value={name}
                  onChange={(e) => {
                    setName(sanitizeTitleInput(e.target.value));
                    if (serverErrors.name) setServerErrors({});
                  }}
                  onBlur={() => setNameTouched(true)}
                  disabled={submitting}
                  placeholder={tModal("namePlaceholder")}
                  className={cn(
                    surfaceInputClassName,
                    nameInvalid && "border-red-500 focus:border-red-500 focus:ring-red-500/20",
                  )}
                />
                {nameError ? (
                  <DuplicateEntryFieldError
                    message={nameError}
                    fieldKey="name"
                    conflict={duplicate.conflict}
                    existingHref={duplicate.existingHref}
                  />
                ) : null}
              </FieldGroup>
              <FieldGroup label={tModal("parent")}>
                <CheckmarkSelect
                  listLabel={tModal("parent")}
                  buttonAriaLabel={tModal("parent")}
                  value={parent}
                  onChange={setParent}
                  options={parentSelectOptions}
                  emptyLabel={tModal("parentPlaceholder")}
                  disabled={submitting}
                  clearable
                  clearAriaLabel={tModal("parentClearAria")}
                  portaled
                  searchable
                  className="w-full"
                />
                {parentLoadError ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">{parentLoadError}</p>
                ) : null}
              </FieldGroup>
            </FormFieldRow>
            <FieldGroup label="Description" htmlFor={descriptionId}>
              <textarea
                id={descriptionId}
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
                placeholder="Enter description"
                className={cn(surfaceInputClassName, "min-h-[5.5rem] resize-y py-2")}
              />
            </FieldGroup>
            <div>
              {compositeLoadError ? (
                <p className="text-sm text-amber-700 dark:text-amber-300">{compositeLoadError}</p>
              ) : null}
              <LineItemsCard
                className={compositeLoadError ? "mt-2" : undefined}
                title="Parts & Labour"
                count={
                  partTab === "labour"
                    ? `${labourRows.filter((r) => r.item).length} labour`
                    : tModal("itemCount", { count: partsRows.filter((r) => r.item).length })
                }
                headerRight={
                  <ItemSourceSearch
                    key={partTab}
                    sources={partTab === "labour" ? ["item"] : ["prebuild", "item"]}
                    itemType={partTab === "labour" ? "service" : "goods"}
                    placeholder={partTab === "labour" ? "Search labour" : "Search item or prebuild"}
                    disabled={submitting}
                    excludeIds={pickedItemIds}
                    className="w-60 sm:w-72"
                    onPick={(pick) => {
                      if (pick.item) {
                        const picked = pick.item;
                        setCompositeOptions((prev) =>
                          prev.some((o) => o.id === picked.id) ? prev : [...prev, picked],
                        );
                      }
                      const itemId = String(pick.itemId);
                      const targetKind: RowKind =
                        pick.item?.item_type === "service" || partTab === "labour" ? "labour" : "parts";
                      setRows((prev) => {
                        if (prev.some((r) => r.item === itemId)) return prev;
                        const emptyIdx = prev.findIndex((r) => !r.item && rowKind(r) === targetKind);
                        if (emptyIdx >= 0) {
                          return prev.map((r, i) => (i === emptyIdx ? { ...r, item: itemId, kind: targetKind } : r));
                        }
                        return [...prev, { id: nextRowId(), item: itemId, abbreviation: "", kind: targetKind }];
                      });
                    }}
                  />
                }
              >
                <div className="flex items-center gap-1 border-b border-slate-200 bg-slate-50/60 px-4 pt-2 dark:border-slate-800 dark:bg-slate-900/40">
                  {(
                    [
                      { id: "parts", label: "Parts", count: partsRows.filter((r) => r.item).length },
                      { id: "labour", label: "Labour", count: labourRows.filter((r) => r.item).length },
                    ] as const
                  ).map((tab) => {
                    const active = partTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPartTab(tab.id)}
                        className={
                          active
                            ? "relative -mb-px inline-flex items-center gap-1.5 border-b-2 border-[color:var(--dash-accent)] px-3 py-2 text-xs font-semibold text-[color:var(--dash-accent)]"
                            : "relative -mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                        }
                      >
                        <span>{tab.label}</span>
                        <span className="rounded-full bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {tab.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <LineItemsTable
                  minWidth={partTab === "labour" ? "min-w-[68rem]" : "min-w-[44rem]"}
                  columns={
                    partTab === "labour"
                      ? [
                          { id: "item", header: "Name", width: "w-[14rem]" },
                          { id: "basePay", header: "Base Pay/hr", width: "w-[7.5rem]", align: "right" },
                          { id: "benefit", header: "Benefit/hr", width: "w-[6.5rem]", align: "right" },
                          { id: "margin", header: "Margin/hr", width: "w-[6.5rem]", align: "right" },
                          { id: "other", header: "Other/hr", width: "w-[6.5rem]", align: "right" },
                          { id: "clientCharge", header: "Client Charge/hr", width: "w-[8.5rem]", align: "right" },
                          { id: "hours", header: "Install Hrs", width: "w-[6.5rem]", align: "center" },
                          { id: "abbr", header: <>{tModal("abbreviation")} <span className="text-red-500">*</span></>, width: "w-[11rem]" },
                        ]
                      : [
                          { id: "item", header: "Name" },
                          { id: "cost", header: "Cost price", width: "w-[7.5rem]", align: "center" },
                          { id: "sell", header: "Sell price", width: "w-[7.5rem]", align: "center" },
                          { id: "markup", header: "Markup", width: "w-[6rem]", align: "center" },
                          { id: "abbr", header: <>{tModal("abbreviation")} <span className="text-red-500">*</span></>, width: "w-[11rem]" },
                        ]
                  }
                >
                  {activeRows.map((row) => {
                    const errors = rowErrors[row.id];
                    const pickedItem = optionById.get(row.item);
                    const labourHours = parseItemNumber(pickedItem?.installation_hours);
                    const costNum = Number(pickedItem?.cost_price);
                    const sellNum = Number(pickedItem?.selling_price);
                    const hasCost = pickedItem?.cost_price != null && pickedItem.cost_price !== "" && Number.isFinite(costNum);
                    const hasSell = pickedItem?.selling_price != null && pickedItem.selling_price !== "" && Number.isFinite(sellNum);
                    const markupPct = hasCost && hasSell && costNum > 0 ? Math.round(((sellNum - costNum) / costNum) * 100) : null;
                    return (
                    <LineItemsRow key={row.id}>
                      <LineItemsCell className="align-top">
                        <CheckmarkSelect
                          listLabel="Name"
                          buttonAriaLabel="Name"
                          value={row.item}
                          onChange={(value) => {
                            clearRowError(row.id, "item");
                            setRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, item: value } : x)));
                          }}
                          options={compositeOptionsForRow(row.id, partTab)}
                          emptyLabel={partTab === "labour" ? "Select labour" : tModal("compositeItemPlaceholder")}
                          disabled={submitting}
                          invalid={Boolean(errors?.item)}
                          portaled
                          searchable
                          size="sm"
                          className="w-full"
                          onAdd={
                            compositeQuickCreate.onAdd && partTab === "parts"
                              ? () => {
                                  pendingCompositeRowRef.current = row.id;
                                  compositeQuickCreate.onAdd?.();
                                }
                              : undefined
                          }
                          addAriaLabel={compositeQuickCreate.addAriaLabel}
                          addLabel={compositeQuickCreate.addLabel}
                        />
                        {errors?.item ? <p className={fieldErrorTextClassName}>{errors.item}</p> : null}
                      </LineItemsCell>
                      {partTab === "labour" ? (
                        <>
                          <CompositeLabourPriceCells item={pickedItem} />
                          <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-300">
                            {pickedItem && labourHours > 0 ? labourHours : "—"}
                          </LineItemsCell>
                        </>
                      ) : (
                        <>
                          <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-300">
                            {hasCost ? costNum.toFixed(2) : "—"}
                          </LineItemsCell>
                          <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-300">
                            {hasSell ? sellNum.toFixed(2) : "—"}
                          </LineItemsCell>
                          <LineItemsCell align="center" className="tabular-nums text-slate-600 dark:text-slate-300">
                            {markupPct != null ? `${markupPct}%` : "—"}
                          </LineItemsCell>
                        </>
                      )}
                      <LineItemsCell className="align-top">
                        <input
                          type="text"
                          autoComplete="off"
                          value={row.abbreviation}
                          maxLength={GROUP_ABBREVIATION_MAX_LENGTH}
                          onChange={(e) => {
                            const value = normalizeGroupAbbreviation(e.target.value);
                            clearRowError(row.id, "abbreviation");
                            setRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, abbreviation: value } : x)));
                          }}
                          disabled={submitting}
                          placeholder={tModal("abbreviationPlaceholder")}
                          className={cn(
                            surfaceInputClassName,
                            "h-8 w-full text-sm",
                            errors?.abbreviation && "border-red-500 focus:border-red-500 focus:ring-red-500/20",
                          )}
                        />
                        {errors?.abbreviation ? (
                          <p className={fieldErrorTextClassName}>{errors.abbreviation}</p>
                        ) : null}
                      </LineItemsCell>
                      <LineItemsRemoveCell
                        label={tModal("removeCompositeItem")}
                        disabled={submitting || (activeRows.length <= 1 && !row.item && !row.abbreviation)}
                        onRemove={() => {
                          setRowErrors((prev) => {
                            const { [row.id]: _, ...rest } = prev;
                            return rest;
                          });
                          setRows((prev) => normalizeRows(prev.filter((x) => x.id !== row.id)));
                        }}
                      />
                    </LineItemsRow>
                    );
                  })}
                </LineItemsTable>
                <LineItemsAddBar>
                  <LineItemsAddButton
                    disabled={submitting}
                    onClick={() =>
                      setRows((prev) => [...prev, { id: nextRowId(), item: "", abbreviation: "", kind: partTab }])
                    }
                  >
                    {partTab === "labour" ? "Add labour" : "Add part"}
                  </LineItemsAddButton>
                </LineItemsAddBar>
              </LineItemsCard>
            </div>
          </form>
        )}
      </SurfaceShell>
    </div>
  );
}
