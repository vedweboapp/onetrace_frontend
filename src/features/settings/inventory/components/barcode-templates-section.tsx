"use client";

import * as React from "react";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import {
  useBarcodeTemplatesStore,
  type BarcodeLabelTemplate,
  type BarcodePageSize,
} from "@/features/items/store/barcode-templates.store";
import {
  AppButton,
  AppModal,
  FieldGroup,
  surfaceInputClassName,
} from "@/shared/ui";
import { SettingsSection, SettingsSwitch } from "./inventory-settings-ui";

function summarize(tpl: BarcodeLabelTemplate): string {
  if (tpl.pageSize === "custom_label") {
    return `Roll Label · ${tpl.labelWidthMm} × ${tpl.labelHeightMm} mm · Barcode ${tpl.barHeightMm} mm`;
  }
  const paper = tpl.pageSize === "letter" ? "US Letter" : "A4 Sheet";
  return `${paper} · ${tpl.cols} cols · ${tpl.labelWidthMm} × ${tpl.labelHeightMm} mm · Bar ${tpl.barHeightMm} mm`;
}

export function BarcodeTemplatesSection() {
  const templates = useBarcodeTemplatesStore((s) => s.templates);
  const loadTemplates = useBarcodeTemplatesStore((s) => s.loadTemplates);
  const addTemplate = useBarcodeTemplatesStore((s) => s.addTemplate);
  const updateTemplate = useBarcodeTemplatesStore((s) => s.updateTemplate);
  const deleteTemplate = useBarcodeTemplatesStore((s) => s.deleteTemplate);
  const setDefaultTemplate = useBarcodeTemplatesStore((s) => s.setDefaultTemplate);

  React.useEffect(() => {
    void loadTemplates(true);
  }, [loadTemplates]);

  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<BarcodeLabelTemplate | null>(null);
  const [name, setName] = React.useState("");
  const [pageSize, setPageSize] = React.useState<BarcodePageSize>("a4");
  const [cols, setCols] = React.useState("3");
  const [labelWidthMm, setLabelWidthMm] = React.useState("56");
  const [labelHeightMm, setLabelHeightMm] = React.useState("33");
  const [barHeightMm, setBarHeightMm] = React.useState("17");
  const [showName, setShowName] = React.useState(true);
  const [showValue, setShowValue] = React.useState(true);
  const [isDefault, setIsDefault] = React.useState(false);
  const [nameError, setNameError] = React.useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setName("");
    setPageSize("a4");
    setCols("3");
    setLabelWidthMm("56");
    setLabelHeightMm("33");
    setBarHeightMm("17");
    setShowName(true);
    setShowValue(true);
    setIsDefault(false);
    setNameError(null);
    setOpen(true);
  }

  function openEdit(tpl: BarcodeLabelTemplate) {
    setEditing(tpl);
    setName(tpl.name);
    setPageSize(tpl.pageSize);
    setCols(String(tpl.cols));
    setLabelWidthMm(String(tpl.labelWidthMm));
    setLabelHeightMm(String(tpl.labelHeightMm));
    setBarHeightMm(String(tpl.barHeightMm));
    setShowName(tpl.showName);
    setShowValue(tpl.showValue);
    setIsDefault(tpl.isDefault);
    setNameError(null);
    setOpen(true);
  }

  function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Template name is required.");
      return;
    }
    const payload: Omit<BarcodeLabelTemplate, "id"> = {
      name: trimmed,
      pageSize,
      cols: pageSize === "custom_label" ? 1 : Math.max(1, Math.min(6, Number(cols) || 3)),
      labelWidthMm: Math.max(25, Number(labelWidthMm) || 56),
      labelHeightMm: Math.max(15, Number(labelHeightMm) || 33),
      barHeightMm: Math.max(6, Math.min(40, Number(barHeightMm) || 17)),
      showName,
      showValue,
      isDefault,
    };
    if (editing) {
      updateTemplate(editing.id, payload);
    } else {
      addTemplate(payload);
    }
    setOpen(false);
  }

  return (
    <>
      <SettingsSection
        title="Label Templates"
        description="Set the label size and layout for barcode printing. Pick a template each time you print."
      >
        <div className="space-y-3 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {templates.length} {templates.length === 1 ? "template" : "templates"} configured
            </p>
            <AppButton type="button" variant="secondary" size="sm" onClick={openCreate}>
              <Plus className="size-3.5" aria-hidden />
              Add Template
            </AppButton>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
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
                    {summarize(tpl)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {!tpl.isDefault ? (
                    <AppButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setDefaultTemplate(tpl.id)}
                    >
                      Make Default
                    </AppButton>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => openEdit(tpl)}
                    aria-label={`Edit ${tpl.name}`}
                    className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Pencil className="size-3.5" aria-hidden />
                  </button>
                  {templates.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => deleteTemplate(tpl.id)}
                      aria-label={`Delete ${tpl.name}`}
                      className="inline-flex size-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </SettingsSection>

      <AppModal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit Label Template" : "New Label Template"}
        titleId="barcode-template-form-title"
        footer={
          <>
            <AppButton type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </AppButton>
            <AppButton type="button" variant="primary" size="sm" onClick={save}>
              Save Template
            </AppButton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <FieldGroup label="Template Name" htmlFor="barcode-tpl-name" required>
            <input
              id="barcode-tpl-name"
              value={name}
              placeholder="e.g. Thermal Roll 50 × 25 mm"
              onChange={(e) => {
                setName(e.target.value);
                if (nameError) setNameError(null);
              }}
              className={cn(surfaceInputClassName, nameError && "border-red-500")}
            />
            {nameError ? <p className="mt-1 text-xs text-red-600">{nameError}</p> : null}
          </FieldGroup>

          <FieldGroup label="Label Type" htmlFor="barcode-tpl-page">
            <select
              id="barcode-tpl-page"
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value as BarcodePageSize)}
              className={surfaceInputClassName}
            >
              <option value="a4">A4 Sheet</option>
              <option value="letter">US Letter Sheet</option>
              <option value="custom_label">Roll Label (Thermal)</option>
            </select>
          </FieldGroup>

          <div className="grid grid-cols-2 gap-3">
            <FieldGroup label="Label Width (mm)" htmlFor="barcode-tpl-w">
              <input
                id="barcode-tpl-w"
                type="number"
                min={25}
                max={210}
                value={labelWidthMm}
                onChange={(e) => setLabelWidthMm(e.target.value)}
                className={surfaceInputClassName}
              />
            </FieldGroup>
            <FieldGroup label="Label Height (mm)" htmlFor="barcode-tpl-h">
              <input
                id="barcode-tpl-h"
                type="number"
                min={15}
                max={297}
                value={labelHeightMm}
                onChange={(e) => setLabelHeightMm(e.target.value)}
                className={surfaceInputClassName}
              />
            </FieldGroup>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {pageSize !== "custom_label" ? (
              <FieldGroup label="Labels Per Row" htmlFor="barcode-tpl-cols">
                <input
                  id="barcode-tpl-cols"
                  type="number"
                  min={1}
                  max={6}
                  value={cols}
                  onChange={(e) => setCols(e.target.value)}
                  className={surfaceInputClassName}
                />
              </FieldGroup>
            ) : null}
            <FieldGroup label="Barcode Height (mm)" htmlFor="barcode-tpl-barh">
              <input
                id="barcode-tpl-barh"
                type="number"
                min={6}
                max={40}
                value={barHeightMm}
                onChange={(e) => setBarHeightMm(e.target.value)}
                className={surfaceInputClassName}
              />
            </FieldGroup>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 px-4 dark:divide-slate-800 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-sm text-slate-700 dark:text-slate-200">Show Item Name</span>
              <SettingsSwitch checked={showName} onChange={setShowName} ariaLabel="Show Item Name" />
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-sm text-slate-700 dark:text-slate-200">Show Barcode Value</span>
              <SettingsSwitch checked={showValue} onChange={setShowValue} ariaLabel="Show Barcode Value" />
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <span className="text-sm text-slate-700 dark:text-slate-200">Use as Default Template</span>
              <SettingsSwitch checked={isDefault} onChange={setIsDefault} ariaLabel="Use as Default Template" />
            </div>
          </div>
        </div>
      </AppModal>
    </>
  );
}
