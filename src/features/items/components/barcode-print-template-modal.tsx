"use client";

import * as React from "react";
import { Check, Plus, Printer, Star } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import { AppButton, AppModal, FieldGroup, surfaceInputClassName } from "@/shared/ui";
import {
  getDefaultBarcodeTemplate,
  useBarcodeTemplatesStore,
  type BarcodeLabelTemplate,
  type BarcodePageSize,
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
  const addTemplate = useBarcodeTemplatesStore((s) => s.addTemplate);
  const defaultTpl = React.useMemo(() => getDefaultBarcodeTemplate(templates), [templates]);
  const [selectedId, setSelectedId] = React.useState<string>(defaultTpl.id);
  const [creating, setCreating] = React.useState(false);
  const [savingNew, setSavingNew] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newPageSize, setNewPageSize] = React.useState<BarcodePageSize>("a4");
  const [newCols, setNewCols] = React.useState("3");
  const [newWidth, setNewWidth] = React.useState("56");
  const [newHeight, setNewHeight] = React.useState("33");
  const [newBarHeight, setNewBarHeight] = React.useState("17");

  React.useEffect(() => {
    if (open) {
      setCreating(false);
      void loadTemplates(true);
    }
  }, [open, loadTemplates]);

  React.useEffect(() => {
    if (open) setSelectedId(defaultTpl.id);
  }, [open, defaultTpl.id]);

  const selected = templates.find((t) => t.id === selectedId) ?? defaultTpl;

  async function handleSaveNewTemplate() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSavingNew(true);
    try {
      await addTemplate({
        name: trimmed,
        pageSize: newPageSize,
        cols: newPageSize === "custom_label" ? 1 : Math.max(1, Number(newCols) || 3),
        labelWidthMm: Math.max(10, Number(newWidth) || 56),
        labelHeightMm: Math.max(10, Number(newHeight) || 33),
        barHeightMm: Math.max(5, Number(newBarHeight) || 17),
        showName: true,
        showValue: true,
        isDefault: false,
      });
      setCreating(false);
      setNewName("");
    } finally {
      setSavingNew(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={() => (!loading && !savingNew ? onClose() : undefined)}
      title={creating ? "New Label Template" : "Choose Label Template"}
      titleId="barcode-print-template-title"
      closeOnBackdrop={!loading && !savingNew}
      isBusy={loading || savingNew}
      footer={
        creating ? (
          <>
            <AppButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={savingNew}
              onClick={() => setCreating(false)}
            >
              Back
            </AppButton>
            <AppButton
              type="button"
              variant="primary"
              size="sm"
              loading={savingNew}
              disabled={savingNew || !newName.trim()}
              onClick={() => void handleSaveNewTemplate()}
            >
              Save Template
            </AppButton>
          </>
        ) : (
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
              Print {itemCount === 1 ? "Barcode" : `${itemCount} Barcodes`}
            </AppButton>
          </>
        )
      }
    >
      {creating ? (
        <div className="space-y-3">
          <FieldGroup label="Template Name" htmlFor="quick-tpl-name" required>
            <input
              id="quick-tpl-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Thermal Roll 50 × 25 mm"
              className={surfaceInputClassName}
              autoFocus
            />
          </FieldGroup>
          <FieldGroup label="Label Type" htmlFor="quick-tpl-type">
            <select
              id="quick-tpl-type"
              value={newPageSize}
              onChange={(e) => setNewPageSize(e.target.value as BarcodePageSize)}
              className={surfaceInputClassName}
            >
              <option value="a4">A4 Sheet</option>
              <option value="letter">US Letter</option>
              <option value="custom_label">Roll Label</option>
            </select>
          </FieldGroup>
          <div className="grid grid-cols-2 gap-3">
            <FieldGroup label="Width (mm)" htmlFor="quick-tpl-w">
              <input
                id="quick-tpl-w"
                type="number"
                min={10}
                value={newWidth}
                onChange={(e) => setNewWidth(e.target.value)}
                className={surfaceInputClassName}
              />
            </FieldGroup>
            <FieldGroup label="Height (mm)" htmlFor="quick-tpl-h">
              <input
                id="quick-tpl-h"
                type="number"
                min={10}
                value={newHeight}
                onChange={(e) => setNewHeight(e.target.value)}
                className={surfaceInputClassName}
              />
            </FieldGroup>
            {newPageSize !== "custom_label" ? (
              <FieldGroup label="Labels Per Row" htmlFor="quick-tpl-cols">
                <input
                  id="quick-tpl-cols"
                  type="number"
                  min={1}
                  max={6}
                  value={newCols}
                  onChange={(e) => setNewCols(e.target.value)}
                  className={surfaceInputClassName}
                />
              </FieldGroup>
            ) : null}
            <FieldGroup label="Barcode Height (mm)" htmlFor="quick-tpl-bar">
              <input
                id="quick-tpl-bar"
                type="number"
                min={5}
                value={newBarHeight}
                onChange={(e) => setNewBarHeight(e.target.value)}
                className={surfaceInputClassName}
              />
            </FieldGroup>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Select the label layout to generate your printable barcode PDF.
            </p>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-[color:var(--dash-accent)] transition hover:bg-[color:var(--dash-accent)]/10"
            >
              <Plus className="size-3.5" aria-hidden />
              Add New
            </button>
          </div>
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
                      ? "border-[color:var(--dash-accent)] bg-[color:var(--dash-accent)]/5 ring-1 ring-[color:var(--dash-accent)]/20"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-700",
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {tpl.name}
                      </span>
                      {tpl.isDefault ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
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
                      "flex size-5 shrink-0 items-center justify-center rounded-full border",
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
      )}
    </AppModal>
  );
}
