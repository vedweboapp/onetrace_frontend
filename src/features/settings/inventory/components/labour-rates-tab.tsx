"use client";

import * as React from "react";
import { Pencil, Power, PowerOff, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { getApiErrorDisplayMessage, toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { reportLocalFormSubmitApiError } from "@/shared/form";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import {
  AddButton,
  AppButton,
  AppModal,
  ConfirmDialog,
  DashboardLoadErrorState,
  DataTablePaginationBar,
  DataTableRowActionsMenu,
  FieldGroup,
  ListPageEmptyStates,
  ListPageSearchField,
  NumericInput,
  surfaceInputClassName,
  type DataTableRowMenuItem,
} from "@/shared/ui";
import {
  createLabourRate,
  deleteLabourRate,
  fetchLabourRatesPage,
  updateLabourRate,
} from "../api/inventory-settings.api";
import type {
  LabourChargeType,
  LabourRate,
  LabourRatePagination,
  LabourRateUnit,
} from "../types/inventory-settings.types";
import { SettingsSwitch, SettingsTabIntro } from "./inventory-settings-ui";

const PAGE_SIZE = 20;
const RATE_UNITS: readonly LabourRateUnit[] = ["per_hour", "fixed"];

function normalizeUnit(raw: LabourRate["rate_unit"]): LabourRateUnit {
  return raw === "fixed" ? "fixed" : "per_hour";
}

function normalizeChargeType(raw: unknown): LabourChargeType {
  return raw === "fixed" ? "fixed" : "percentage";
}

function numOrNull(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function computeClientCharge(
  baseRaw: string,
  bType: LabourChargeType,
  bRaw: string,
  mType: LabourChargeType,
  mRaw: string,
  oType: LabourChargeType,
  oRaw: string,
): string {
  const base = Number(baseRaw);
  const baseN = Number.isFinite(base) && base >= 0 ? base : 0;
  const addPart = (mode: LabourChargeType, raw: string) => {
    const v = Number(raw);
    if (!Number.isFinite(v) || v <= 0) return 0;
    return mode === "percentage" ? (baseN * v) / 100 : v;
  };
  const total =
    baseN +
    addPart(bType, bRaw) +
    addPart(mType, mRaw) +
    addPart(oType, oRaw);
  return total > 0 ? total.toFixed(2) : "";
}

type FormErrors = { name?: string; rate?: string };

export function LabourRatesTab({ onChanged }: { onChanged?: () => void }) {
  const t = useTranslations("Dashboard.inventorySettings.labourRates");
  const tList = useTranslations("Dashboard.list");
  const dateFmt = useDashboardDateFormat();
  const { formatMoneyValue, affix } = useOrgCurrency();

  const [search, setSearch] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [items, setItems] = React.useState<LabourRate[]>([]);
  const [pagination, setPagination] = React.useState<LabourRatePagination>({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: PAGE_SIZE,
    next: null,
    previous: null,
  });
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);
  const [busyId, setBusyId] = React.useState<number | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LabourRate | null>(null);
  const [name, setName] = React.useState("");
  const [rate, setRate] = React.useState("");
  const [unit, setUnit] = React.useState<LabourRateUnit>("per_hour");
  const [benefitType, setBenefitType] = React.useState<LabourChargeType>("percentage");
  const [benefitCost, setBenefitCost] = React.useState("");
  const [marginType, setMarginType] = React.useState<LabourChargeType>("percentage");
  const [marginCost, setMarginCost] = React.useState("");
  const [otherChargesType, setOtherChargesType] = React.useState<LabourChargeType>("percentage");
  const [otherChargesCost, setOtherChargesCost] = React.useState("");
  const [clientCharge, setClientCharge] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [isDefault, setIsDefault] = React.useState(false);
  const [isActive, setIsActive] = React.useState(true);
  const [errors, setErrors] = React.useState<FormErrors>({});
  const [saving, setSaving] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<LabourRate | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    fetchLabourRatesPage(page, PAGE_SIZE, { search: search || undefined })
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setPagination(res.pagination);
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(getApiErrorDisplayMessage(err, t("loadError")));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, search, refreshNonce, t]);

  const refresh = React.useCallback(() => {
    setRefreshNonce((n) => n + 1);
    onChanged?.();
  }, [onChanged]);

  const openCreate = React.useCallback(() => {
    setEditing(null);
    setName("");
    setRate("");
    setUnit("per_hour");
    setBenefitType("percentage");
    setBenefitCost("");
    setMarginType("percentage");
    setMarginCost("");
    setOtherChargesType("percentage");
    setOtherChargesCost("");
    setClientCharge("");
    setDescription("");
    setIsDefault(items.length === 0);
    setIsActive(true);
    setErrors({});
    setFormOpen(true);
  }, [items.length]);

  const openEdit = React.useCallback((row: LabourRate) => {
    setEditing(row);
    setName(row.name ?? "");
    const baseVal = row.base_pay_per_hour ?? row.rate;
    const baseStr = baseVal != null ? String(baseVal) : "";
    const bType = normalizeChargeType(row.benefit_cost_per_hour_type);
    const bStr = row.benefit_cost_per_hour != null ? String(row.benefit_cost_per_hour) : "";
    const mType = normalizeChargeType(row.margin_cost_per_hour_type);
    const mStr = row.margin_cost_per_hour != null ? String(row.margin_cost_per_hour) : "";
    const oType = normalizeChargeType(row.other_charges_per_hour_type);
    const oStr = row.other_charges_per_hour != null ? String(row.other_charges_per_hour) : "";
    setRate(baseStr);
    setUnit(normalizeUnit(row.rate_unit));
    setBenefitType(bType);
    setBenefitCost(bStr);
    setMarginType(mType);
    setMarginCost(mStr);
    setOtherChargesType(oType);
    setOtherChargesCost(oStr);
    setClientCharge(
      row.client_charge_per_hour != null && String(row.client_charge_per_hour).trim() !== ""
        ? String(row.client_charge_per_hour)
        : computeClientCharge(baseStr, bType, bStr, mType, mStr, oType, oStr),
    );
    setDescription(row.description ?? "");
    setIsDefault(Boolean(row.is_default));
    setIsActive(row.is_active);
    setErrors({});
    setFormOpen(true);
  }, []);

  async function submitForm() {
    const next: FormErrors = {};
    const trimmedName = name.trim();
    const rateNum = Number(rate);
    if (!trimmedName) next.name = t("validationName");
    if (rate.trim() === "" || !Number.isFinite(rateNum) || rateNum < 0) next.rate = t("validationRate");
    setErrors(next);
    if (next.name || next.rate) return;

    const body = {
      name: trimmedName,
      rate: rateNum,
      rate_unit: "per_hour" as LabourRateUnit,
      base_pay_per_hour: rateNum,
      benefit_cost_per_hour_type: benefitType,
      benefit_cost_per_hour: numOrNull(benefitCost),
      margin_cost_per_hour_type: marginType,
      margin_cost_per_hour: numOrNull(marginCost),
      other_charges_per_hour_type: otherChargesType,
      other_charges_per_hour: numOrNull(otherChargesCost),
      client_charge_per_hour: numOrNull(clientCharge),
      description: description.trim() || null,
      is_default: isDefault && isActive,
      is_active: isActive,
    };

    setSaving(true);
    try {
      if (editing) {
        await updateLabourRate(editing.id, body);
        toastSuccess(t("saved"));
      } else {
        await createLabourRate(body);
        toastSuccess(t("created"));
      }
      setFormOpen(false);
      refresh();
    } catch (err: unknown) {
      reportLocalFormSubmitApiError(err, setErrors, t("saveError"));
    } finally {
      setSaving(false);
    }
  }

  const runRowUpdate = React.useCallback(
    async (row: LabourRate, body: Parameters<typeof updateLabourRate>[1], success: string) => {
      setBusyId(row.id);
      try {
        await updateLabourRate(row.id, body);
        toastSuccess(success);
        refresh();
      } catch (err: unknown) {
        toastApiError(err, t("saveError"));
      } finally {
        setBusyId(null);
      }
    },
    [refresh, t],
  );

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteLabourRate(deleteTarget.id);
      toastSuccess(t("deleted"));
      setDeleteTarget(null);
      refresh();
    } catch (err: unknown) {
      toastApiError(err, t("saveError"));
    } finally {
      setDeleting(false);
    }
  }

  const rowMenu = React.useCallback(
    (row: LabourRate) => {
      const menu: DataTableRowMenuItem[] = [
        { id: "edit", label: t("edit"), icon: Pencil, onSelect: () => openEdit(row) },
      ];
      if (!row.is_default && row.is_active) {
        menu.push({
          id: "default",
          label: t("setDefault"),
          icon: Star,
          disabled: busyId === row.id,
          onSelect: () => void runRowUpdate(row, { is_default: true }, t("defaultSetToast")),
        });
      }
      menu.push(
        row.is_active
          ? {
              id: "deactivate",
              label: t("deactivate"),
              icon: PowerOff,
              disabled: busyId === row.id,
              onSelect: () => void runRowUpdate(row, { is_active: false, is_default: false }, t("deactivatedToast")),
            }
          : {
              id: "activate",
              label: t("activate"),
              icon: Power,
              disabled: busyId === row.id,
              onSelect: () => void runRowUpdate(row, { is_active: true }, t("activatedToast")),
            },
        { id: "delete", label: t("delete"), icon: Trash2, tone: "danger", onSelect: () => setDeleteTarget(row) },
      );
      return <DataTableRowActionsMenu menuAriaLabel={tList("openRowActions")} items={menu} />;
    },
    [busyId, openEdit, runRowUpdate, t, tList],
  );

  const columns = React.useMemo(() => {
    const c = entityCol<LabourRate>();
    return [
      c.custom("name", t("table.name"), (row) => (
        <div className="min-w-0">
          <span className="inline-flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
            {row.name}
            {row.is_default ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                <Star className="size-3 fill-current" aria-hidden />
                {t("defaultBadge")}
              </span>
            ) : null}
          </span>
          {row.description ? (
            <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{row.description}</span>
          ) : null}
        </div>
      )),
      c.custom("rate", t("table.rate"), (row) => (
        <span className="tabular-nums font-medium text-slate-800 dark:text-slate-100">
          {formatMoneyValue(row.rate)}
          <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-400">
            {t(`unitsShort.${normalizeUnit(row.rate_unit)}`)}
          </span>
        </span>
      )),
      c.status("is_active", t("table.status"), (r) => r.is_active, t("status.active"), t("status.inactive")),
      c.custom(
        "created",
        t("table.created"),
        (row) => (
          <span className="text-slate-500 dark:text-slate-400">{formatFlexibleApiDate(row.created_at, dateFmt)}</span>
        ),
        { responsive: "sm" },
      ),
      c.actions("actions", t("table.actions"), rowMenu),
    ];
  }, [t, formatMoneyValue, dateFmt, rowMenu]);

  const pageRange = getListPageRange(pagination);
  const hasSearch = Boolean(search.trim());

  return (
    <div className="space-y-5">
      <SettingsTabIntro
        title={t("title")}
        description={t("description")}
        action={<AddButton onClick={openCreate}>{t("add")}</AddButton>}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-800/80">
          <ListPageSearchField
            value={search}
            onCommit={(q) => {
              setSearch(q.trim());
              setPage(1);
            }}
            placeholder={t("searchPlaceholder")}
            className="sm:max-w-xs"
            density="compact"
          />
        </div>

        {loadError ? (
          <DashboardLoadErrorState message={loadError} onRetry={() => setRefreshNonce((n) => n + 1)} fill={false} compact />
        ) : loading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-6">
            <ListPageEmptyStates
              emptyStateKind={hasSearch ? "filtered" : "onboarding"}
              onboarding={{ iconName: "customization", title: t("emptyTitle"), description: t("emptyDescription") }}
              onClearFilters={() => {
                setSearch("");
                setPage(1);
              }}
            />
          </div>
        ) : (
          <>
            <EntityDataTable columns={columns} rows={items} />
            <DataTablePaginationBar
              pagination={pagination}
              summary={t("pageLabel", { start: pageRange.start, end: pageRange.end, total: pagination.total_records })}
              prevLabel={tList("prev")}
              nextLabel={tList("next")}
              onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
              onNext={() => setPage(pagination.current_page + 1)}
              onPageSelect={setPage}
            />
          </>
        )}
      </div>

      <AppModal
        open={formOpen}
        onClose={() => (!saving ? setFormOpen(false) : undefined)}
        title={editing ? t("modal.editTitle") : t("modal.createTitle")}
        titleId="labour-rate-form-title"
        closeOnBackdrop={!saving}
        isBusy={saving}
        footer={
          <>
            <AppButton type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setFormOpen(false)}>
              {t("modal.cancel")}
            </AppButton>
            <AppButton type="button" variant="primary" size="sm" loading={saving} onClick={() => void submitForm()}>
              {t("modal.save")}
            </AppButton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <FieldGroup
            label={
              <span>
                {t("modal.name")} <span className="text-red-500">*</span>
              </span>
            }
            htmlFor="labour-rate-name"
          >
            <input
              id="labour-rate-name"
              value={name}
              placeholder={t("modal.namePlaceholder")}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
              }}
              className={cn(surfaceInputClassName, errors.name && "border-red-500 focus:border-red-500 focus:ring-red-500/20")}
              autoComplete="off"
            />
            {errors.name ? <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.name}</p> : null}
          </FieldGroup>

          <FieldGroup
            label={
              <span>
                Base Rate Per Hour <span className="text-red-500">*</span>
              </span>
            }
            htmlFor="labour-rate-rate"
          >
            <div className="relative min-w-0">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                {affix}
              </span>
              <input
                id="labour-rate-rate"
                type="number"
                min={0}
                step="0.01"
                value={rate}
                placeholder="0.00"
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setRate(nextVal);
                  setClientCharge(
                    computeClientCharge(
                      nextVal,
                      benefitType,
                      benefitCost,
                      marginType,
                      marginCost,
                      otherChargesType,
                      otherChargesCost,
                    ),
                  );
                  if (errors.rate) setErrors((p) => ({ ...p, rate: undefined }));
                }}
                className={cn(
                  surfaceInputClassName,
                  "pl-10 pr-12 tabular-nums",
                  errors.rate && "border-red-500 focus:border-red-500 focus:ring-red-500/20",
                )}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                / hr
              </span>
            </div>
            {errors.rate ? <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.rate}</p> : null}
          </FieldGroup>

          <FieldGroup label="Benefit Cost Per Hour" htmlFor="labour-rate-benefit-cost">
            <div className="flex items-stretch">
              <select
                aria-label="Benefit Cost Per Hour type"
                value={benefitType}
                disabled={saving}
                onChange={(e) => {
                  const nextType: LabourChargeType = e.target.value === "fixed" ? "fixed" : "percentage";
                  setBenefitType(nextType);
                  setClientCharge(
                    computeClientCharge(
                      rate,
                      nextType,
                      benefitCost,
                      marginType,
                      marginCost,
                      otherChargesType,
                      otherChargesCost,
                    ),
                  );
                }}
                className="h-9 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed</option>
              </select>
              <NumericInput
                id="labour-rate-benefit-cost"
                maxDecimals={2}
                value={benefitCost}
                onChange={(nextVal) => {
                  setBenefitCost(nextVal);
                  setClientCharge(
                    computeClientCharge(
                      rate,
                      benefitType,
                      nextVal,
                      marginType,
                      marginCost,
                      otherChargesType,
                      otherChargesCost,
                    ),
                  );
                }}
                disabled={saving}
                className="rounded-l-none"
              />
            </div>
          </FieldGroup>

          <FieldGroup label="Margin Cost Per Hour" htmlFor="labour-rate-margin-cost">
            <div className="flex items-stretch">
              <select
                aria-label="Margin Cost Per Hour type"
                value={marginType}
                disabled={saving}
                onChange={(e) => {
                  const nextType: LabourChargeType = e.target.value === "fixed" ? "fixed" : "percentage";
                  setMarginType(nextType);
                  setClientCharge(
                    computeClientCharge(
                      rate,
                      benefitType,
                      benefitCost,
                      nextType,
                      marginCost,
                      otherChargesType,
                      otherChargesCost,
                    ),
                  );
                }}
                className="h-9 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed</option>
              </select>
              <NumericInput
                id="labour-rate-margin-cost"
                maxDecimals={2}
                value={marginCost}
                onChange={(nextVal) => {
                  setMarginCost(nextVal);
                  setClientCharge(
                    computeClientCharge(
                      rate,
                      benefitType,
                      benefitCost,
                      marginType,
                      nextVal,
                      otherChargesType,
                      otherChargesCost,
                    ),
                  );
                }}
                disabled={saving}
                className="rounded-l-none"
              />
            </div>
          </FieldGroup>

          <FieldGroup label="Other Charges Per Hour" htmlFor="labour-rate-other-cost">
            <div className="flex items-stretch">
              <select
                aria-label="Other Charges Per Hour type"
                value={otherChargesType}
                disabled={saving}
                onChange={(e) => {
                  const nextType: LabourChargeType = e.target.value === "fixed" ? "fixed" : "percentage";
                  setOtherChargesType(nextType);
                  setClientCharge(
                    computeClientCharge(
                      rate,
                      benefitType,
                      benefitCost,
                      marginType,
                      marginCost,
                      nextType,
                      otherChargesCost,
                    ),
                  );
                }}
                className="h-9 rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed</option>
              </select>
              <NumericInput
                id="labour-rate-other-cost"
                maxDecimals={2}
                value={otherChargesCost}
                onChange={(nextVal) => {
                  setOtherChargesCost(nextVal);
                  setClientCharge(
                    computeClientCharge(
                      rate,
                      benefitType,
                      benefitCost,
                      marginType,
                      marginCost,
                      otherChargesType,
                      nextVal,
                    ),
                  );
                }}
                disabled={saving}
                className="rounded-l-none"
              />
            </div>
          </FieldGroup>

          <FieldGroup label="Client Charge Per Hour" htmlFor="labour-rate-client-charge">
            <div className="relative min-w-0">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                {affix}
              </span>
              <input
                id="labour-rate-client-charge"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={clientCharge}
                placeholder="0.00"
                disabled={saving}
                onChange={(e) => setClientCharge(e.target.value)}
                className={cn(surfaceInputClassName, "pl-10 tabular-nums")}
              />
            </div>
          </FieldGroup>

          <FieldGroup label={t("modal.description")} htmlFor="labour-rate-description">
            <textarea
              id="labour-rate-description"
              rows={3}
              value={description}
              placeholder={t("modal.descriptionPlaceholder")}
              onChange={(e) => setDescription(e.target.value)}
              className={cn(surfaceInputClassName, "h-auto resize-y py-2")}
            />
          </FieldGroup>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 px-4 dark:divide-slate-800 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t("modal.default")}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t("modal.defaultHint")}</p>
              </div>
              <SettingsSwitch
                checked={isDefault && isActive}
                disabled={!isActive}
                onChange={setIsDefault}
                ariaLabel={t("modal.default")}
              />
            </div>
            {editing ? (
              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{t("modal.active")}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t("modal.activeHint")}</p>
                </div>
                <SettingsSwitch checked={isActive} onChange={setIsActive} ariaLabel={t("modal.active")} />
              </div>
            ) : null}
          </div>
        </div>
      </AppModal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => (!deleting ? setDeleteTarget(null) : undefined)}
        onConfirm={() => void confirmDelete()}
        title={t("deleteConfirmTitle")}
        body={t("deleteConfirmBody")}
        highlight={deleteTarget?.name}
        confirmLabel={t("delete")}
        cancelLabel={t("modal.cancel")}
        isBusy={deleting}
      />
    </div>
  );
}
