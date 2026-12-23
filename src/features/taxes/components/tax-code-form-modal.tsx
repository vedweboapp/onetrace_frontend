"use client";

import * as React from "react";
import { createTax } from "@/features/taxes/api/tax.api";
import type { Tax, TaxType } from "@/features/taxes/types/tax.types";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { AppButton, AppModal, FieldGroup, surfaceInputClassName } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

export function TaxCodeFormModal({
  open,
  defaultTaxType = "both",
  onClose,
  onSaved,
}: {
  open: boolean;
  defaultTaxType?: TaxType;
  onClose: () => void;
  onSaved: (created: Tax) => void;
}) {
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [rate, setRate] = React.useState("");
  const [taxType, setTaxType] = React.useState<TaxType>(defaultTaxType);
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<{ code?: string; name?: string; rate?: string }>({});

  React.useEffect(() => {
    if (!open) return;
    setCode("");
    setName("");
    setRate("");
    setTaxType(defaultTaxType);
    setErrors({});
  }, [open, defaultTaxType]);

  async function submit() {
    const next: { code?: string; name?: string; rate?: string } = {};
    if (!code.trim()) next.code = "Tax code is required.";
    if (!name.trim()) next.name = "Tax name is required.";
    const rateNum = Number.parseFloat(rate);
    if (rate.trim() === "" || Number.isNaN(rateNum) || rateNum < 0) {
      next.rate = "Enter a valid non-negative percentage.";
    }
    setErrors(next);
    if (next.code || next.name || next.rate) return;

    setSaving(true);
    try {
      const created = await createTax({
        code: code.trim(),
        name: name.trim(),
        rate: rateNum.toFixed(2),
        tax_type: taxType,
        is_active: true,
      });
      toastSuccess("Tax code created.");
      onSaved(created);
      onClose();
    } catch (err) {
      toastApiError(err, "Failed to create tax code.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={() => (!saving ? onClose() : undefined)}
      title="Add Tax Code"
      titleId="quick-tax-code-modal-title"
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
      <div className="space-y-4">
        <FieldGroup label="Code" htmlFor="quick-tax-code" required>
          <input
            id="quick-tax-code"
            value={code}
            placeholder="e.g. VAT-20"
            disabled={saving}
            onChange={(e) => {
              setCode(e.target.value);
              if (errors.code) setErrors((p) => ({ ...p, code: undefined }));
            }}
            className={cn(surfaceInputClassName, errors.code && "border-red-500")}
            autoFocus
          />
          {errors.code ? <p className="mt-1 text-xs text-red-600">{errors.code}</p> : null}
        </FieldGroup>

        <FieldGroup label="Tax Name" htmlFor="quick-tax-name" required>
          <input
            id="quick-tax-name"
            value={name}
            placeholder="e.g. Standard VAT"
            disabled={saving}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
            }}
            className={cn(surfaceInputClassName, errors.name && "border-red-500")}
          />
          {errors.name ? <p className="mt-1 text-xs text-red-600">{errors.name}</p> : null}
        </FieldGroup>

        <FieldGroup label="Rate (%)" htmlFor="quick-tax-rate" required>
          <div className="relative">
            <input
              id="quick-tax-rate"
              type="number"
              step="0.01"
              min="0"
              value={rate}
              placeholder="20.00"
              disabled={saving}
              onChange={(e) => {
                setRate(e.target.value);
                if (errors.rate) setErrors((p) => ({ ...p, rate: undefined }));
              }}
              className={cn(surfaceInputClassName, "pr-8 tabular-nums", errors.rate && "border-red-500")}
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
              %
            </span>
          </div>
          {errors.rate ? <p className="mt-1 text-xs text-red-600">{errors.rate}</p> : null}
        </FieldGroup>

        <FieldGroup label="Tax Type" htmlFor="quick-tax-type">
          <select
            id="quick-tax-type"
            value={taxType}
            disabled={saving}
            onChange={(e) => {
              const v = e.target.value;
              setTaxType(v === "purchase" || v === "sales" ? v : "both");
            }}
            className={surfaceInputClassName}
          >
            <option value="both">Both (Purchase & Sales)</option>
            <option value="purchase">Purchase</option>
            <option value="sales">Sales</option>
          </select>
        </FieldGroup>
      </div>
    </AppModal>
  );
}
