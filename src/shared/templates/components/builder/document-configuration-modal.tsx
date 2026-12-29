"use client";

import React, { useState } from "react";
import { AppButton, AppModal } from "@/shared/ui";
import { DOCUMENT_PRESETS } from "./document-configuration";
import type { DocumentConfiguration, DocumentPreset } from "./document-configuration";

interface DocumentConfigurationModalProps {
  open: boolean;
  value: DocumentConfiguration;
  onClose: () => void;
  onApply: (configuration: DocumentConfiguration) => void;
}

interface ConfigurationDraft {
  preset: DocumentPreset;
  pageWidth: number;
  pageHeight: number;
  backgroundColor: string;
}

export function DocumentConfigurationModal({
  open,
  value,
  onClose,
  onApply,
}: DocumentConfigurationModalProps) {
  const [draft, setDraft] = useState<ConfigurationDraft>({
    preset: value.preset,
    pageWidth: value.pageWidth,
    pageHeight: value.pageHeight,
    backgroundColor: value.backgroundColor,
  });

  const isValidSize =
    Number.isFinite(draft.pageWidth) &&
    Number.isFinite(draft.pageHeight) &&
    draft.pageWidth >= 100 &&
    draft.pageWidth <= 10000 &&
    draft.pageHeight >= 100 &&
    draft.pageHeight <= 10000;
  const previewScale = Math.min(64 / draft.pageWidth, 78 / draft.pageHeight);

  const selectPreset = (preset: DocumentPreset) => {
    if (preset === "CUSTOM") {
      setDraft((current) => ({ ...current, preset }));
      return;
    }
    const dimensions = DOCUMENT_PRESETS[preset];
    setDraft({
      ...draft,
      preset,
      pageWidth: dimensions.pageWidth,
      pageHeight: dimensions.pageHeight,
    });
  };

  const handleApply = () => {
    if (!isValidSize) return;
    onApply({
      preset: draft.preset,
      pageWidth: draft.pageWidth,
      pageHeight: draft.pageHeight,
      backgroundColor: draft.backgroundColor,
    });
    onClose();
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title="Configure Document"
      size="md"
      className="max-w-[620px] w-full"
      footer={
        <div className="flex items-center justify-end gap-2 w-full">
          <AppButton variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </AppButton>
          <AppButton
            variant="primary"
            size="sm"
            onClick={handleApply}
            disabled={!isValidSize}
          >
            Apply
          </AppButton>
        </div>
      }
    >
      <div className="grid grid-cols-[1fr_150px] gap-6">
        <div className="space-y-5">
          <div className="space-y-2">
            <label
              htmlFor="document-page-preset"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Page size
            </label>
            <select
              id="document-page-preset"
              value={draft.preset}
              onChange={(event) => selectPreset(event.target.value as DocumentPreset)}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {Object.entries(DOCUMENT_PRESETS).map(([key, preset]) => (
                <option key={key} value={key}>
                  {preset.label}
                </option>
              ))}
              {draft.preset === "CUSTOM" && (
                <option value="CUSTOM">Previously saved custom size</option>
              )}
            </select>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="document-background-color"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              Page background
            </label>
            <div className="flex items-center gap-3">
              <input
                id="document-background-color"
                type="color"
                value={draft.backgroundColor}
                onChange={(event) =>
                  setDraft({ ...draft, backgroundColor: event.target.value })
                }
                className="size-9 cursor-pointer rounded border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-slate-800"
              />
              <span className="font-mono text-xs uppercase text-slate-500 dark:text-slate-400">
                {draft.backgroundColor}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-2 rounded-lg bg-slate-100 p-3 dark:bg-slate-800/70">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Page preview
          </span>
          <div className="flex h-[90px] w-full items-center justify-center">
            <div
              className="border border-slate-400 shadow-sm dark:border-slate-500"
              style={{
                width: `${draft.pageWidth * previewScale}px`,
                height: `${draft.pageHeight * previewScale}px`,
                backgroundColor: draft.backgroundColor,
              }}
              aria-label={`${draft.pageWidth} by ${draft.pageHeight} pixel page preview`}
            />
          </div>
          <span className="text-center text-[10px] text-slate-500 dark:text-slate-400">
            {draft.pageWidth} × {draft.pageHeight} px
          </span>
        </div>
      </div>
    </AppModal>
  );
}
