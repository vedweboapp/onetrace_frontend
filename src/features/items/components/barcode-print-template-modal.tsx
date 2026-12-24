"use client";

import * as React from "react";
import { Check, Printer, Star } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import { AppButton, AppModal } from "@/shared/ui";
import {
  getDefaultBarcodeTemplate,
  useBarcodeTemplatesStore,
  type BarcodeLabelTemplate,
} from "../store/barcode-templates.store";

function templateSummary(tpl: BarcodeLabelTemplate): string {
  if (tpl.pageSize === "custom_label") {
    return `Roll Label · ${tpl.labelWidthMm} × ${tpl.labelHeightMm} mm`;
  }
  const paper = tpl.pageSize === "letter" ? "US Letter" : "A4 Sheet";
  return `${paper} · ${tpl.cols} cols · ${tpl.labelWidthMm} × ${tpl.labelHeightMm} mm`;
}

export function BarcodePrintTemplateModal({
  open,
  itemCount,
  loading,
  onClose,
  onConfirm,
}: {
  open: boolean;
  itemCount: number;
  loading?: boolean;
  onClose: () => void;
  onConfirm: (template: BarcodeLabelTemplate) => void;
}) {
  const templates = useBarcodeTemplatesStore((s) => s.templates);
  const loadTemplates = useBarcodeTemplatesStore((s) => s.loadTemplates);
  const defaultTpl = React.useMemo(() => getDefaultBarcodeTemplate(templates), [templates]);
  const [selectedId, setSelectedId] = React.useState<string>(defaultTpl.id);

  React.useEffect(() => {
    if (open) {
      void loadTemplates(true);
    }
  }, [open, loadTemplates]);

  React.useEffect(() => {
    if (open) setSelectedId(defaultTpl.id);
  }, [open, defaultTpl.id]);

  const selected = templates.find((t) => t.id === selectedId) ?? defaultTpl;

  return (
    <AppModal
      open={open}
      onClose={() => (!loading ? onClose() : undefined)}
      title="Choose Label Template"
      titleId="barcode-print-template-title"
      closeOnBackdrop={!loading}
      isBusy={loading}
      footer={
        <>
          <AppButton type="button" variant="secondary" size="sm" disabled={loading} onClick={onClose}>
            Cancel
          </AppButton>
          <AppButton
            type="button"
            variant="primary"
            size="sm"
            loading={loading}
            onClick={() => onConfirm(selected)}
          >
            <Printer className="size-3.5" aria-hidden />
            Print PDF ({itemCount})
          </AppButton>
        </>
      }
    >
      <div className="space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Pick the label size for this print. Manage templates in{" "}
          <span className="font-medium text-slate-700 dark:text-slate-200">
            Settings → Inventory → Items
          </span>
          .
        </p>

        <div className="space-y-2">
          {templates.map((tpl) => {
            const active = tpl.id === selected.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelectedId(tpl.id)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition",
                  active
                    ? "border-[color:var(--dash-accent)] bg-[color:var(--dash-accent)]/[0.06]"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700",
                )}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                      {tpl.name}
                    </span>
                    {tpl.isDefault ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                        <Star className="size-2.5 fill-current" aria-hidden />
                        Default
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {templateSummary(tpl)}
                  </p>
                </div>
                <span
                  className={cn(
                    "inline-flex size-5 shrink-0 items-center justify-center rounded-full border",
                    active
                      ? "border-[color:var(--dash-accent)] bg-[color:var(--dash-accent)] text-white"
                      : "border-slate-300 dark:border-slate-700",
                  )}
                >
                  {active ? <Check className="size-3" aria-hidden /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </AppModal>
  );
}
