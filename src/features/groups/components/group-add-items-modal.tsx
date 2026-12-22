"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import { updateGroup } from "@/features/groups/api/group.api";
import type { GroupItemRef } from "@/features/groups/types/group.types";
import { ItemSourceSearch } from "@/features/items/components/item-source-search";
import {
  fillGroupRowWithItem,
  GROUP_ABBREVIATION_MAX_LENGTH,
  normalizeGroupAbbreviation,
  validateGroupCompositeRows,
  type GroupCompositeRowError,
} from "@/features/groups/utils/group-composite-rows.util";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { checkmarkOptionsExcludingUsed } from "@/shared/utils/checkmark-options-excluding.util";
import { cn } from "@/core/utils/http.util";
import {
  AppButton,
  AppModal,
  CheckmarkSelect,
  type CheckmarkSelectOption,
  fieldErrorTextClassName,
  LineItemsAddBar,
  LineItemsCard,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
  surfaceInputClassName,
} from "@/shared/ui";

/** Above AppModal (`z-[9999999]`) so the item list is clickable. */
const MODAL_DROPDOWN_Z_INDEX = 10_000_001;

type CompositeRow = { id: string; item: string; abbreviation: string };

function nextRowId(): string {
  return `group-add-item-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

type Props = {
  open: boolean;
  groupId: number;
  existingItems: GroupItemRef[];
  onClose: () => void;
  onSaved: () => void;
};

export function GroupAddItemsModal({
  open,
  groupId,
  existingItems,
  onClose,
  onSaved,
}: Props) {
  const t = useTranslations("Dashboard.groups.modal");
  const [rows, setRows] = React.useState<CompositeRow[]>([
    { id: nextRowId(), item: "", abbreviation: "" },
  ]);
  const [options, setOptions] = React.useState<Item[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [rowErrors, setRowErrors] = React.useState<Record<string, GroupCompositeRowError>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setRows([{ id: nextRowId(), item: "", abbreviation: "" }]);
    setRowErrors({});
    setFormError(null);
    setBusy(false);
    let cancelled = false;
    (async () => {
      setLoadError(null);
      try {
        // Full catalogue: prebuilds + goods + labours/services.
        const { items } = await fetchItemsPage(1, 20, { isActive: true, dropdown: true });
        if (!cancelled) setOptions(items);
      } catch {
        if (!cancelled) setLoadError(t("compositeLoadError"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  const selectOptions = React.useMemo<CheckmarkSelectOption[]>(
    () =>
      options.map((opt) => ({
        value: String(opt.id),
        label: opt.name,
      })),
    [options],
  );

  const existingIds = React.useMemo(
    () => new Set(existingItems.map((entry) => entry.item)),
    [existingItems],
  );

  const pickedIds = React.useMemo(() => {
    const ids = new Set<number>(existingIds);
    for (const r of rows) {
      const n = Number(r.item);
      if (r.item && Number.isFinite(n)) ids.add(n);
    }
    return ids;
  }, [existingIds, rows]);

  function optionsForRow(rowId: string) {
    const current = rows.find((r) => r.id === rowId)?.item ?? "";
    const usedInForm = rows.filter((r) => r.id !== rowId).map((r) => r.item);
    const usedElsewhere = [...existingIds].map(String);
    return checkmarkOptionsExcludingUsed(
      selectOptions,
      [...usedInForm, ...usedElsewhere],
      current,
    );
  }

  function clearRowError(rowId: string, field: keyof GroupCompositeRowError) {
    setFormError(null);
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

  async function handleSave() {
    setFormError(null);
    const { items: newItems, errors } = validateGroupCompositeRows(rows, {
      compositeItemRequired: t("compositeItemRequired"),
      abbreviationRequired: t("abbreviationRequired"),
      abbreviationMaxLength: t("abbreviationMaxLength"),
      duplicateCompositeItem: t("duplicateCompositeItemError"),
    });
    setRowErrors(errors);
    if (Object.keys(errors).length > 0) return;
    if (!newItems || newItems.length === 0) {
      setFormError(t("addItemsEmptyError"));
      return;
    }

    setBusy(true);
    try {
      const merged: GroupItemRef[] = [
        ...existingItems.map((entry) => ({
          item: entry.item,
          abbreviation: entry.abbreviation,
        })),
        ...newItems,
      ];
      await updateGroup(groupId, { items: merged });
      toastSuccess(t("updatedToast"));
      onSaved();
      onClose();
    } catch (error) {
      toastApiError(error, t("compositeLoadError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={t("addItemsTitle")}
      size="lg"
      isBusy={busy}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex justify-end gap-2">
          <AppButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            {t("cancel")}
          </AppButton>
          <AppButton
            type="button"
            variant="primary"
            size="sm"
            loading={busy}
            disabled={busy}
            onClick={() => void handleSave()}
          >
            {t("addItemsSave")}
          </AppButton>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("compositeItemsHint")}</p>
        {loadError ? (
          <p className="text-sm text-amber-700 dark:text-amber-300">{loadError}</p>
        ) : null}
        <LineItemsCard>
          <LineItemsTable
            minWidth="min-w-[30rem]"
            columns={[
              { id: "item", header: t("compositeItem"), required: true },
              { id: "abbr", header: t("abbreviation"), width: "w-[11rem]", required: true },
            ]}
          >
          {rows.map((row) => {
            const err = rowErrors[row.id];
            return (
              <LineItemsRow key={row.id} className="align-top">
                <LineItemsCell className="align-top">
                  <CheckmarkSelect
                    listLabel={t("compositeItem")}
                    buttonAriaLabel={t("compositeItem")}
                    value={row.item}
                    onChange={(value) => {
                      clearRowError(row.id, "item");
                      setRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, item: value } : r)),
                      );
                    }}
                    options={optionsForRow(row.id)}
                    emptyLabel={t("compositeItemPlaceholder")}
                    disabled={busy}
                    invalid={Boolean(err?.item)}
                    portaled
                    portalZIndex={MODAL_DROPDOWN_Z_INDEX}
                    searchable
                    size="sm"
                    className="w-full"
                  />
                  {err?.item ? <p className={fieldErrorTextClassName}>{err.item}</p> : null}
                </LineItemsCell>
                <LineItemsCell className="align-top">
                  <input
                    type="text"
                    value={row.abbreviation}
                    maxLength={GROUP_ABBREVIATION_MAX_LENGTH}
                    disabled={busy}
                    onChange={(e) => {
                      const next = normalizeGroupAbbreviation(e.target.value);
                      clearRowError(row.id, "abbreviation");
                      setRows((prev) =>
                        prev.map((r) => (r.id === row.id ? { ...r, abbreviation: next } : r)),
                      );
                    }}
                    placeholder={t("abbreviationPlaceholder")}
                    className={cn(
                      surfaceInputClassName,
                      "h-8 text-sm",
                      err?.abbreviation && "border-red-500 focus:border-red-500 focus:ring-red-500/20",
                    )}
                  />
                  {err?.abbreviation ? (
                    <p className={fieldErrorTextClassName}>{err.abbreviation}</p>
                  ) : null}
                </LineItemsCell>
                <LineItemsRemoveCell
                  label={t("removeCompositeItem")}
                  disabled={busy || (rows.length <= 1 && !row.item && !row.abbreviation)}
                  onRemove={() => {
                    setFormError(null);
                    setRowErrors((prev) => {
                      const { [row.id]: _, ...rest } = prev;
                      return rest;
                    });
                    setRows((prev) => {
                      const next = prev.filter((r) => r.id !== row.id);
                      return next.length > 0 ? next : [{ id: nextRowId(), item: "", abbreviation: "" }];
                    });
                  }}
                />
              </LineItemsRow>
            );
          })}
          </LineItemsTable>
          <LineItemsAddBar>
            <ItemSourceSearch
              sources={["prebuild", "item"]}
              disabled={busy}
              excludeIds={pickedIds}
              onPick={(pick) => {
                setFormError(null);
                if (pick.item) {
                  const picked = pick.item;
                  setOptions((prev) => (prev.some((o) => o.id === picked.id) ? prev : [...prev, picked]));
                }
                setRows((prev) => fillGroupRowWithItem(prev, String(pick.itemId), nextRowId));
              }}
            />
          </LineItemsAddBar>
        </LineItemsCard>
        {formError ? <p className={fieldErrorTextClassName}>{formError}</p> : null}
      </div>
    </AppModal>
  );
}
