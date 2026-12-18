"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createGroup, fetchGroupsPage, updateGroup } from "@/features/groups/api/group.api";
import type { Group } from "@/features/groups/types/group.types";
import {
  buildGroupParentPayload,
  isSelectableParentGroup,
  resolveParentGroupId,
} from "@/features/groups/utils/group-parent-payload.util";
import {
  validateGroupCompositeRows,
  normalizeGroupAbbreviation,
  fillGroupRowWithItem,
  GROUP_ABBREVIATION_MAX_LENGTH,
  type GroupCompositeRowError,
} from "@/features/groups/utils/group-composite-rows.util";
import { fetchItemsPage } from "@/features/items/api/item.api";
import { ItemSourceSearch } from "@/features/items/components/item-source-search";
import type { Item } from "@/features/items/types/item.types";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { routes } from "@/shared/config/routes";
import { buildEntityDetailHrefAfterSave } from "@/shared/utils/detail-from-list.util";
import { usePathname } from "@/i18n/navigation";
import { useQuickCreate } from "@/shared/hooks/use-quick-create";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
import { cn } from "@/core/utils/http.util";
import { checkmarkOptionsExcludingUsed } from "@/shared/utils/checkmark-options-excluding.util";
import {
  AppButton,
  AppModal,
  CheckmarkSelect,
  type CheckmarkSelectOption,
  FieldGroup,
  FieldErrorText,
  FormFieldRow,
  fieldErrorTextClassName,
  LineItemsAddBar,
  LineItemsCard,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
  surfaceInputClassName,
} from "@/shared/ui";

type Props = {
  open: boolean;
  onClose: () => void;
  mode: "create" | "edit";
  group: Group | null;
  onSaved: () => void;
  /** When false, stay on the current page after save (e.g. quote Parts & Labour). Default true. */
  navigateAfterSave?: boolean;
};

type CompositeRow = { id: string; item: string; abbreviation: string };

/** Above AppModal (`z-[9999999]`) so parent/item lists stay clickable. */
const MODAL_DROPDOWN_Z_INDEX = 10_000_001;

function nextRowId(): string {
  return `group-comp-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function GroupFormModal({
  open,
  onClose,
  mode,
  group,
  onSaved,
  navigateAfterSave = true,
}: Props) {
  const t = useTranslations("Dashboard.groups.modal");
  const router = useRouter();
  const pathname = usePathname();
  const pendingCompositeRowRef = React.useRef<string | null>(null);

  const nameId = React.useId();
  const [name, setName] = React.useState("");
  const [parent, setParent] = React.useState("");
  const [rows, setRows] = React.useState<CompositeRow[]>([{ id: nextRowId(), item: "", abbreviation: "" }]);
  const [compositeOptions, setCompositeOptions] = React.useState<Item[]>([]);
  const [groupOptions, setGroupOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const [compositeLoadError, setCompositeLoadError] = React.useState<string | null>(null);
  const [parentLoadError, setParentLoadError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [nameTouched, setNameTouched] = React.useState(false);
  const [rowErrors, setRowErrors] = React.useState<Record<string, GroupCompositeRowError>>({});

  const nameInvalid = nameTouched && name.trim().length === 0;
  const compositeSelectOptions = React.useMemo<CheckmarkSelectOption[]>(
    () => compositeOptions.map((opt) => ({ value: String(opt.id), label: opt.name })),
    [compositeOptions],
  );
  const parentSelectOptions = React.useMemo(
    () =>
      mode === "edit" && group
        ? groupOptions.filter((opt) => opt.value !== String(group.id))
        : groupOptions,
    [group, groupOptions, mode],
  );

  const compositeQuickCreate = useQuickCreate({
    kind: "composite-item",
    returnTo: pathname,
    getFormDraft: open && mode === "create" ? () => ({ name, parent, rows }) : undefined,
  });

  const compositeOptionsForRow = React.useCallback(
    (rowId: string) =>
      checkmarkOptionsExcludingUsed(
        compositeSelectOptions,
        rows.filter((r) => r.id !== rowId).map((r) => r.item),
        rows.find((r) => r.id === rowId)?.item ?? "",
      ),
    [compositeSelectOptions, rows],
  );

  React.useEffect(() => {
    let cancelled = false;
    if (!open) return;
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
        setCompositeLoadError(t("compositeLoadError"));
      }
      if (groupsResult.status === "fulfilled") {
        const excludeId = mode === "edit" && group ? group.id : undefined;
        setGroupOptions(
          groupsResult.value.items
            .filter((g) => isSelectableParentGroup(g, excludeId))
            .map((g) => ({ value: String(g.id), label: g.name })),
        );
      } else {
        setParentLoadError(t("parentLoadError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [group, mode, open, t]);

  React.useEffect(() => {
    if (!open) return;
    if (mode === "edit" && group) {
      setName(group.name ?? "");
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
    } else {
      setName("");
      setParent("");
      setRows([{ id: nextRowId(), item: "", abbreviation: "" }]);
    }
    setNameTouched(false);
    setRowErrors({});
  }, [open, mode, group]);

  const pickedItemIds = React.useMemo(
    () => new Set(rows.map((r) => Number(r.item)).filter((n) => Number.isFinite(n) && n > 0)),
    [rows],
  );

  function normalizeRows(next: CompositeRow[]): CompositeRow[] {
    return next.length > 0 ? next : [{ id: nextRowId(), item: "", abbreviation: "" }];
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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setNameTouched(true);
    if (!name.trim()) return;

    const { items: compositeItems, errors } = validateGroupCompositeRows(rows, {
      compositeItemRequired: t("compositeItemRequired"),
      abbreviationRequired: t("abbreviationRequired"),
      abbreviationMaxLength: t("abbreviationMaxLength"),
      duplicateCompositeItem: t("duplicateCompositeItemError"),
    });
    setRowErrors(errors);
    if (compositeItems == null) return;

    setSubmitting(true);
    try {
      const saved =
        mode === "edit" && group
          ? await updateGroup(group.id, {
              name: name.trim(),
              items: compositeItems,
              ...buildGroupParentPayload(parent, "update"),
            })
          : await createGroup({
              name: name.trim(),
              items: compositeItems,
              ...buildGroupParentPayload(parent, "create"),
            });
      toastSuccess(mode === "edit" ? t("updatedToast") : t("createdToast"));
      onSaved();
      onClose();
      if (navigateAfterSave) {
        router.push(buildEntityDetailHrefAfterSave(routes.dashboard.groups, saved.id, routes.dashboard.groups));
      }
    } catch (error) {
      toastApiError(error);
    } finally {
      setSubmitting(false);
    }
  }

  function handleCloseAttempt() {
    if (!submitting) onClose();
  }

  return (
    <AppModal
      open={open}
      onClose={handleCloseAttempt}
      title={mode === "edit" ? t("editTitle") : t("createTitle")}
      size="xl"
      showCloseButton
      closeOnBackdrop={!submitting}
      isBusy={submitting}
      footer={
        <>
          <AppButton type="button" variant="secondary" size="sm" disabled={submitting} onClick={handleCloseAttempt}>
            {t("cancel")}
          </AppButton>
          <AppButton type="submit" form="group-form" variant="primary" size="sm" loading={submitting}>
            {mode === "edit" ? t("saveChanges") : t("save")}
          </AppButton>
        </>
      }
    >
      <form id="group-form" className="space-y-5" onSubmit={(e) => void submit(e)}>
        <FormFieldRow cols="2" from="md">
          <FieldGroup label={t("name")} htmlFor={nameId} required>
            <input
              id={nameId}
              type="text"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(sanitizeTitleInput(e.target.value))}
              onBlur={() => setNameTouched(true)}
              disabled={submitting}
              placeholder={t("namePlaceholder")}
              className={surfaceInputClassName}
            />
            {nameInvalid ? <FieldErrorText>{t("nameError")}</FieldErrorText> : null}
          </FieldGroup>
          <FieldGroup label={t("parent")}>
            <CheckmarkSelect
              listLabel={t("parent")}
              buttonAriaLabel={t("parent")}
              value={parent}
              onChange={setParent}
              options={parentSelectOptions}
              emptyLabel={t("parentPlaceholder")}
              disabled={submitting}
              clearable
              clearAriaLabel={t("parentClearAria")}
              portaled
              portalZIndex={MODAL_DROPDOWN_Z_INDEX}
              searchable
              className="w-full"
            />
            {parentLoadError ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">{parentLoadError}</p>
            ) : null}
          </FieldGroup>
        </FormFieldRow>

        <div>
          {compositeLoadError ? (
            <p className="text-sm text-amber-700 dark:text-amber-300">{compositeLoadError}</p>
          ) : null}
          <LineItemsCard className={compositeLoadError ? "mt-2" : undefined}>
            <LineItemsTable
              minWidth="min-w-[30rem]"
              columns={[
                { id: "item", header: t("compositeItem"), required: true },
                { id: "abbr", header: t("abbreviation"), width: "w-[11rem]", required: true },
              ]}
            >
              {rows.map((row) => {
                const errors = rowErrors[row.id];
                return (
                <LineItemsRow key={row.id}>
                  <LineItemsCell className="align-top">
                    <CheckmarkSelect
                      listLabel={t("compositeItem")}
                      buttonAriaLabel={t("compositeItem")}
                      value={row.item}
                      onChange={(value) => {
                        clearRowError(row.id, "item");
                        setRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, item: value } : x)));
                      }}
                      options={compositeOptionsForRow(row.id)}
                      emptyLabel={t("compositeItemPlaceholder")}
                      disabled={submitting}
                      invalid={Boolean(errors?.item)}
                      portaled
                      portalZIndex={MODAL_DROPDOWN_Z_INDEX}
                      searchable
                      size="sm"
                      className="w-full"
                      onAdd={
                        compositeQuickCreate.onAdd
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
                      placeholder={t("abbreviationPlaceholder")}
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
                    label={t("removeCompositeItem")}
                    disabled={submitting || (rows.length <= 1 && !row.item && !row.abbreviation)}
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
              <ItemSourceSearch
                sources={["prebuild", "item"]}
                disabled={submitting}
                excludeIds={pickedItemIds}
                onPick={(pick) => {
                  if (pick.item) {
                    const picked = pick.item;
                    setCompositeOptions((prev) =>
                      prev.some((o) => o.id === picked.id) ? prev : [...prev, picked],
                    );
                  }
                  setRows((prev) => fillGroupRowWithItem(prev, String(pick.itemId), nextRowId));
                }}
              />
            </LineItemsAddBar>
          </LineItemsCard>
        </div>
      </form>
    </AppModal>
  );
}
