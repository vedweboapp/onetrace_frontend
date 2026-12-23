"use client";

import * as React from "react";
import { ArrowLeft, Pencil, Power, PowerOff, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { getApiErrorDisplayMessage, toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { reportLocalFormSubmitApiError } from "@/shared/form";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import {
  AddButton,
  AppButton,
  ConfirmDialog,
  DashboardLoadErrorState,
  DataTablePaginationBar,
  DataTableRowActionsMenu,
  FieldGroup,
  FormFieldRow,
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
} from "../types/inventory-settings.types";
import { SettingsTabIntro } from "./inventory-settings-ui";

const PAGE_SIZE = 20;

function normalizeChargeType(raw: unknown): LabourChargeType {
  return raw === "fixed" ? "fixed" : "percentage";
}

function numOrNull(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function numStr(raw: string | number | null | undefined): string {
  if (raw == null || raw === "") return "";
  const n = Number(raw);
  return Number.isFinite(n) ? String(n) : "";
}

type ChargeState = { type: LabourChargeType; value: string };

function computeClientCharge(baseRaw: string, charges: ChargeState[]): string {
  const base = Number(baseRaw);
  const baseN = Number.isFinite(base) && base >= 0 ? base : 0;
  const extra = charges.reduce((sum, c) => {
    const v = Number(c.value);
    if (!Number.isFinite(v) || v <= 0) return sum;
    return sum + (c.type === "percentage" ? (baseN * v) / 100 : v);
  }, 0);
  const total = baseN + extra;
  return total > 0 ? total.toFixed(2) : "";
}

type FormErrors = { name?: string; base_pay_per_hour?: string };

function ChargeField({
  id,
  label,
  charge,
  disabled,
  affix,
  onChange,
}: {
  id: string;
  label: string;
  charge: ChargeState;
  disabled: boolean;
  affix: string;
  onChange: (next: ChargeState) => void;
}) {
  return (
    <FieldGroup label={label} htmlFor={id}>
      <div className="flex items-stretch">
        <select
          aria-label={`${label} type`}
          value={charge.type}
          disabled={disabled}
          onChange={(e) => onChange({ ...charge, type: normalizeChargeType(e.target.value) })}
          className="h-[var(--form-control-height,2.5rem)] rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm text-slate-700 outline-none focus:border-[color:var(--dash-accent)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="percentage">Percentage (%)</option>
          <option value="fixed">Fixed ({affix})</option>
        </select>
        <NumericInput
          id={id}
          maxDecimals={2}
          value={charge.value}
          placeholder="0"
          onChange={(value) => onChange({ ...charge, value })}
          disabled={disabled}
          className="rounded-l-none"
        />
      </div>
    </FieldGroup>
  );
}

export function LabourRatesTab({ onChanged }: { onChanged?: () => void }) {
  const t = useTranslations("Dashboard.inventorySettings.labourRates");
  const tList = useTranslations("Dashboard.list");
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
  const [basePay, setBasePay] = React.useState("");
  const [benefit, setBenefit] = React.useState<ChargeState>({ type: "percentage", value: "" });
  const [margin, setMargin] = React.useState<ChargeState>({ type: "percentage", value: "" });
  const [other, setOther] = React.useState<ChargeState>({ type: "percentage", value: "" });
  const [clientCharge, setClientCharge] = React.useState("");
  const [description, setDescription] = React.useState("");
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

  const updateCharges = React.useCallback(
    (next: { base?: string; benefit?: ChargeState; margin?: ChargeState; other?: ChargeState }) => {
      const b = next.base ?? basePay;
      const bn = next.benefit ?? benefit;
      const mg = next.margin ?? margin;
      const ot = next.other ?? other;
      if (next.base !== undefined) setBasePay(next.base);
      if (next.benefit) setBenefit(next.benefit);
      if (next.margin) setMargin(next.margin);
      if (next.other) setOther(next.other);
      setClientCharge(computeClientCharge(b, [bn, mg, ot]));
    },
    [basePay, benefit, margin, other],
  );

  const openCreate = React.useCallback(() => {
    setEditing(null);
    setName("");
    setBasePay("");
    setBenefit({ type: "percentage", value: "" });
    setMargin({ type: "percentage", value: "" });
    setOther({ type: "percentage", value: "" });
    setClientCharge("");
    setDescription("");
    setErrors({});
    setFormOpen(true);
  }, []);

  const openEdit = React.useCallback((row: LabourRate) => {
    const base = numStr(row.base_pay_per_hour ?? row.rate);
    const bn: ChargeState = {
      type: normalizeChargeType(row.benefit_cost_per_hour_type),
      value: numStr(row.benefit_cost_per_hour),
    };
    const mg: ChargeState = {
      type: normalizeChargeType(row.margin_cost_per_hour_type),
      value: numStr(row.margin_cost_per_hour),
    };
    const ot: ChargeState = {
      type: normalizeChargeType(row.other_charges_per_hour_type),
      value: numStr(row.other_charges_per_hour),
    };
    setEditing(row);
    setName(row.name ?? "");
    setBasePay(base);
    setBenefit(bn);
    setMargin(mg);
    setOther(ot);
    const saved = numStr(row.client_charge_per_hour);
    setClientCharge(saved ? Number(saved).toFixed(2) : computeClientCharge(base, [bn, mg, ot]));
    setDescription(row.description ?? "");
    setErrors({});
    setFormOpen(true);
  }, []);

  async function submitForm(e?: React.FormEvent) {
    e?.preventDefault();
    const next: FormErrors = {};
    const trimmedName = name.trim();
    const baseNum = Number(basePay);
    if (!trimmedName) next.name = t("validationName");
    if (basePay.trim() === "" || !Number.isFinite(baseNum) || baseNum < 0) {
      next.base_pay_per_hour = "Enter a valid base rate per hour.";
    }
    setErrors(next);
    if (next.name || next.base_pay_per_hour) return;

    const body = {
      name: trimmedName,
      base_pay_per_hour: baseNum,
      benefit_cost_per_hour_type: benefit.type,
      benefit_cost_per_hour: numOrNull(benefit.value),
      margin_cost_per_hour_type: margin.type,
      margin_cost_per_hour: numOrNull(margin.value),
      other_charges_per_hour_type: other.type,
      other_charges_per_hour: numOrNull(other.value),
      client_charge_per_hour: numOrNull(clientCharge),
      description: description.trim() || null,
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
    const dash = <span className="text-slate-400">—</span>;
    const fmtMoney = (val?: string | number | null) => {
      const s = numStr(val);
      return s ? formatMoneyValue(Number(s)) : dash;
    };
    const fmtCharge = (val?: string | number | null, type?: LabourChargeType | null) => {
      const s = numStr(val);
      if (!s) return dash;
      return normalizeChargeType(type) === "fixed" ? formatMoneyValue(Number(s)) : `${Number(s)}%`;
    };
    return [
      c.custom("name", t("table.name"), (row) => (
        <div className="min-w-0">
          <span className="font-medium text-slate-900 dark:text-slate-100">{row.name}</span>
          {row.description ? (
            <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{row.description}</span>
          ) : null}
        </div>
      )),
      c.custom("base_pay_per_hour", "Base Rate/hr", (row) => (
        <span className="tabular-nums font-medium text-slate-800 dark:text-slate-100">
          {fmtMoney(row.base_pay_per_hour ?? row.rate)}
        </span>
      )),
      c.custom("benefit", "Benefit/hr", (row) => (
        <span className="tabular-nums text-slate-700 dark:text-slate-300">
          {fmtCharge(row.benefit_cost_per_hour, row.benefit_cost_per_hour_type)}
        </span>
      )),
      c.custom("margin", "Margin/hr", (row) => (
        <span className="tabular-nums text-slate-700 dark:text-slate-300">
          {fmtCharge(row.margin_cost_per_hour, row.margin_cost_per_hour_type)}
        </span>
      )),
      c.custom("other", "Other/hr", (row) => (
        <span className="tabular-nums text-slate-700 dark:text-slate-300">
          {fmtCharge(row.other_charges_per_hour, row.other_charges_per_hour_type)}
        </span>
      )),
      c.custom("client_charge", "Client Charge/hr", (row) => (
        <span className="tabular-nums font-semibold text-slate-900 dark:text-slate-100">
          {fmtMoney(row.client_charge_per_hour)}
        </span>
      )),
      c.actions("actions", t("table.actions"), rowMenu),
    ];
  }, [t, formatMoneyValue, rowMenu]);

  const pageRange = getListPageRange(pagination);
  const hasSearch = Boolean(search.trim());

  if (formOpen) {
    const invalidCls = "border-red-500 focus:border-red-500 focus:ring-red-500/20";
    return (
      <form className="space-y-5" onSubmit={(e) => void submitForm(e)} noValidate>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label={t("modal.cancel")}
              disabled={saving}
              onClick={() => setFormOpen(false)}
              className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
            <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
              {editing ? t("modal.editTitle") : t("modal.createTitle")}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <AppButton type="button" variant="secondary" size="sm" disabled={saving} onClick={() => setFormOpen(false)}>
              {t("modal.cancel")}
            </AppButton>
            <AppButton type="submit" variant="primary" size="sm" loading={saving}>
              {t("modal.save")}
            </AppButton>
          </div>
        </div>

        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-950">
          <FormFieldRow cols="2" from="md">
            <FieldGroup label={t("modal.name")} htmlFor="labour-rate-name" required>
              <input
                id="labour-rate-name"
                value={name}
                placeholder={t("modal.namePlaceholder")}
                disabled={saving}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
                }}
                className={cn(surfaceInputClassName, errors.name && invalidCls)}
                autoComplete="off"
              />
              {errors.name ? <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.name}</p> : null}
            </FieldGroup>

            <FieldGroup label="Base Rate Per Hour" htmlFor="labour-rate-base" required>
              <div className="relative min-w-0">
                <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-sm font-medium text-slate-400">
                  {affix}
                </span>
                <NumericInput
                  id="labour-rate-base"
                  maxDecimals={2}
                  value={basePay}
                  placeholder="0.00"
                  disabled={saving}
                  invalid={Boolean(errors.base_pay_per_hour)}
                  onChange={(value) => {
                    updateCharges({ base: value });
                    if (errors.base_pay_per_hour) setErrors((p) => ({ ...p, base_pay_per_hour: undefined }));
                  }}
                  className="pl-10 pr-12"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                  / hr
                </span>
              </div>
              {errors.base_pay_per_hour ? (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.base_pay_per_hour}</p>
              ) : null}
            </FieldGroup>
          </FormFieldRow>

          <FormFieldRow cols="2" from="md">
            <ChargeField
              id="labour-rate-benefit"
              label="Benefit Cost Per Hour"
              charge={benefit}
              disabled={saving}
              affix={affix}
              onChange={(next) => updateCharges({ benefit: next })}
            />
            <ChargeField
              id="labour-rate-margin"
              label="Margin Cost Per Hour"
              charge={margin}
              disabled={saving}
              affix={affix}
              onChange={(next) => updateCharges({ margin: next })}
            />
          </FormFieldRow>

          <FormFieldRow cols="2" from="md">
            <ChargeField
              id="labour-rate-other"
              label="Other Charges Per Hour"
              charge={other}
              disabled={saving}
              affix={affix}
              onChange={(next) => updateCharges({ other: next })}
            />
            <FieldGroup label="Client Charge Per Hour" htmlFor="labour-rate-client-charge">
              <div className="relative min-w-0">
                <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-sm font-medium text-slate-400">
                  {affix}
                </span>
                <NumericInput
                  id="labour-rate-client-charge"
                  maxDecimals={2}
                  trimTrailingZeros={false}
                  value={clientCharge}
                  placeholder="0.00"
                  disabled={saving}
                  onChange={setClientCharge}
                  className="pl-10 pr-12"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                  / hr
                </span>
              </div>
            </FieldGroup>
          </FormFieldRow>

          <FieldGroup label={t("modal.description")} htmlFor="labour-rate-description">
            <textarea
              id="labour-rate-description"
              rows={3}
              value={description}
              placeholder={t("modal.descriptionPlaceholder")}
              disabled={saving}
              onChange={(e) => setDescription(e.target.value)}
              className={cn(surfaceInputClassName, "h-auto resize-y py-2")}
            />
          </FieldGroup>
        </div>
      </form>
    );
  }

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
