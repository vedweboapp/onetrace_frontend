"use client";

import * as React from "react";
import { createLabourRate } from "@/features/settings/inventory/api/inventory-settings.api";
import type { LabourChargeType, LabourRate } from "@/features/settings/inventory/types/inventory-settings.types";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { AppButton, AppModal, FieldGroup, NumericInput, surfaceInputClassName } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

function numOrNull(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function computeClient(
  baseRaw: string,
  bType: LabourChargeType,
  bVal: string,
  mType: LabourChargeType,
  mVal: string,
  oType: LabourChargeType,
  oVal: string,
): string {
  const base = Number(baseRaw);
  const baseN = Number.isFinite(base) && base >= 0 ? base : 0;
  const add = (tp: LabourChargeType, v: string) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return tp === "percentage" ? (baseN * n) / 100 : n;
  };
  const tot = baseN + add(bType, bVal) + add(mType, mVal) + add(oType, oVal);
  return tot > 0 ? tot.toFixed(2) : "";
}

export function LabourRateFormModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (created: LabourRate) => void;
}) {
  const { affix } = useOrgCurrency();
  const [name, setName] = React.useState("");
  const [basePay, setBasePay] = React.useState("");
  const [benefitType, setBenefitType] = React.useState<LabourChargeType>("percentage");
  const [benefitCost, setBenefitCost] = React.useState("");
  const [marginType, setMarginType] = React.useState<LabourChargeType>("percentage");
  const [marginCost, setMarginCost] = React.useState("");
  const [otherType, setOtherType] = React.useState<LabourChargeType>("percentage");
  const [otherCost, setOtherCost] = React.useState("");
  const [clientCharge, setClientCharge] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<{ name?: string; base?: string }>({});

  React.useEffect(() => {
    if (!open) return;
    setName("");
    setBasePay("");
    setBenefitType("percentage");
    setBenefitCost("");
    setMarginType("percentage");
    setMarginCost("");
    setOtherType("percentage");
    setOtherCost("");
    setClientCharge("");
    setDescription("");
    setErrors({});
  }, [open]);

  async function submit() {
    const next: { name?: string; base?: string } = {};
    if (!name.trim()) next.name = "Name is required.";
    const baseNum = Number(basePay);
    if (basePay.trim() === "" || !Number.isFinite(baseNum) || baseNum < 0) {
      next.base = "Enter a valid base rate per hour.";
    }
    setErrors(next);
    if (next.name || next.base) return;

    setSaving(true);
    try {
      const created = await createLabourRate({
        name: name.trim(),
        base_pay_per_hour: baseNum,
        benefit_cost_per_hour_type: benefitType,
        benefit_cost_per_hour: numOrNull(benefitCost),
        margin_cost_per_hour_type: marginType,
        margin_cost_per_hour: numOrNull(marginCost),
        other_charges_per_hour_type: otherType,
        other_charges_per_hour: numOrNull(otherCost),
        client_charge_per_hour: numOrNull(clientCharge),
        description: description.trim() || null,
      });
      toastSuccess("Labour rate created.");
      onSaved(created);
      onClose();
    } catch (err) {
      toastApiError(err, "Failed to create labour rate.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={() => (!saving ? onClose() : undefined)}
      title="Add Labour Rate"
      titleId="quick-labour-rate-modal-title"
      closeOnBackdrop={!saving}
      isBusy={saving}
      footer={
        <>
          <AppButton type="button" variant="secondary" size="sm" disabled={saving} onClick={onClose}>
            Cancel
          </AppButton>
          <AppButton type="button" variant="primary" size="sm" loading={saving} onClick={() => void submit()}>
            Save
          </AppButton>
        </>
      }
    >
      <div className="space-y-3.5">
        <FieldGroup label="Name" htmlFor="quick-lr-name" required>
          <input
            id="quick-lr-name"
            value={name}
            placeholder="e.g. Senior Electrician"
            disabled={saving}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
            }}
            className={cn(surfaceInputClassName, errors.name && "border-red-500")}
            autoFocus
          />
          {errors.name ? <p className="mt-1 text-xs text-red-600">{errors.name}</p> : null}
        </FieldGroup>

        <FieldGroup label="Base Rate Per Hour" htmlFor="quick-lr-base" required>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-sm text-slate-400">
              {affix}
            </span>
            <NumericInput
              id="quick-lr-base"
              maxDecimals={2}
              value={basePay}
              placeholder="0.00"
              disabled={saving}
              invalid={Boolean(errors.base)}
              onChange={(v) => {
                setBasePay(v);
                setClientCharge(computeClient(v, benefitType, benefitCost, marginType, marginCost, otherType, otherCost));
                if (errors.base) setErrors((p) => ({ ...p, base: undefined }));
              }}
              className="pl-10 pr-12"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
              / hr
            </span>
          </div>
          {errors.base ? <p className="mt-1 text-xs text-red-600">{errors.base}</p> : null}
        </FieldGroup>

        <FieldGroup label="Benefit Cost Per Hour" htmlFor="quick-lr-benefit">
          <div className="flex items-stretch">
            <select
              value={benefitType}
              disabled={saving}
              onChange={(e) => {
                const nt: LabourChargeType = e.target.value === "fixed" ? "fixed" : "percentage";
                setBenefitType(nt);
                setClientCharge(computeClient(basePay, nt, benefitCost, marginType, marginCost, otherType, otherCost));
              }}
              className="h-[var(--form-control-height,2.5rem)] rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed ({affix})</option>
            </select>
            <NumericInput
              id="quick-lr-benefit"
              maxDecimals={2}
              value={benefitCost}
              placeholder="0"
              disabled={saving}
              onChange={(v) => {
                setBenefitCost(v);
                setClientCharge(computeClient(basePay, benefitType, v, marginType, marginCost, otherType, otherCost));
              }}
              className="rounded-l-none"
            />
          </div>
        </FieldGroup>

        <FieldGroup label="Margin Cost Per Hour" htmlFor="quick-lr-margin">
          <div className="flex items-stretch">
            <select
              value={marginType}
              disabled={saving}
              onChange={(e) => {
                const nt: LabourChargeType = e.target.value === "fixed" ? "fixed" : "percentage";
                setMarginType(nt);
                setClientCharge(computeClient(basePay, benefitType, benefitCost, nt, marginCost, otherType, otherCost));
              }}
              className="h-[var(--form-control-height,2.5rem)] rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed ({affix})</option>
            </select>
            <NumericInput
              id="quick-lr-margin"
              maxDecimals={2}
              value={marginCost}
              placeholder="0"
              disabled={saving}
              onChange={(v) => {
                setMarginCost(v);
                setClientCharge(computeClient(basePay, benefitType, benefitCost, marginType, v, otherType, otherCost));
              }}
              className="rounded-l-none"
            />
          </div>
        </FieldGroup>

        <FieldGroup label="Other Charges Per Hour" htmlFor="quick-lr-other">
          <div className="flex items-stretch">
            <select
              value={otherType}
              disabled={saving}
              onChange={(e) => {
                const nt: LabourChargeType = e.target.value === "fixed" ? "fixed" : "percentage";
                setOtherType(nt);
                setClientCharge(computeClient(basePay, benefitType, benefitCost, marginType, marginCost, nt, otherCost));
              }}
              className="h-[var(--form-control-height,2.5rem)] rounded-l-md border border-r-0 border-slate-200 bg-slate-50 px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed ({affix})</option>
            </select>
            <NumericInput
              id="quick-lr-other"
              maxDecimals={2}
              value={otherCost}
              placeholder="0"
              disabled={saving}
              onChange={(v) => {
                setOtherCost(v);
                setClientCharge(computeClient(basePay, benefitType, benefitCost, marginType, marginCost, otherType, v));
              }}
              className="rounded-l-none"
            />
          </div>
        </FieldGroup>

        <FieldGroup label="Client Charge Per Hour" htmlFor="quick-lr-client">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-sm text-slate-400">
              {affix}
            </span>
            <NumericInput
              id="quick-lr-client"
              maxDecimals={2}
              trimTrailingZeros={false}
              value={clientCharge}
              placeholder="0.00"
              disabled={saving}
              onChange={setClientCharge}
              className="pl-10 pr-12"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
              / hr
            </span>
          </div>
        </FieldGroup>

        <FieldGroup label="Description" htmlFor="quick-lr-desc">
          <textarea
            id="quick-lr-desc"
            rows={2}
            value={description}
            placeholder="Optional description"
            disabled={saving}
            onChange={(e) => setDescription(e.target.value)}
            className={cn(surfaceInputClassName, "h-auto resize-y py-2")}
          />
        </FieldGroup>
      </div>
    </AppModal>
  );
}
