import { create } from "zustand";
import { persist } from "zustand/middleware";

export type BarcodePageSize = "a4" | "letter" | "custom_label";

export type BarcodeLabelTemplate = {
  id: string;
  name: string;
  pageSize: BarcodePageSize;
  /** Columns per page (ignored for single-label thermal rolls where cols = 1). */
  cols: number;
  /** Label width in mm (used for custom_label page width or reference). */
  labelWidthMm: number;
  /** Label height in mm (used for custom_label page height or row height). */
  labelHeightMm: number;
  /** Barcode bars height in mm. */
  barHeightMm: number;
  showName: boolean;
  showValue: boolean;
  isDefault: boolean;
};

export const DEFAULT_BARCODE_TEMPLATE: BarcodeLabelTemplate = {
  id: "tpl-default-a4-3col",
  name: "A4 Sheet – 3 Per Row",
  pageSize: "a4",
  cols: 3,
  labelWidthMm: 56,
  labelHeightMm: 33,
  barHeightMm: 17,
  showName: true,
  showValue: true,
  isDefault: true,
};

type BarcodeTemplatesState = {
  templates: BarcodeLabelTemplate[];
  addTemplate: (input: Omit<BarcodeLabelTemplate, "id">) => void;
  updateTemplate: (id: string, patch: Partial<Omit<BarcodeLabelTemplate, "id">>) => void;
  deleteTemplate: (id: string) => void;
  setDefaultTemplate: (id: string) => void;
};

function ensureOneDefault(list: BarcodeLabelTemplate[]): BarcodeLabelTemplate[] {
  if (list.length === 0) return [DEFAULT_BARCODE_TEMPLATE];
  if (list.some((t) => t.isDefault)) return list;
  return list.map((t, i) => (i === 0 ? { ...t, isDefault: true } : t));
}

export const useBarcodeTemplatesStore = create<BarcodeTemplatesState>()(
  persist(
    (set) => ({
      templates: [DEFAULT_BARCODE_TEMPLATE],

      addTemplate: (input) =>
        set((state) => {
          const id = `tpl-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
          const nextItem: BarcodeLabelTemplate = { ...input, id };
          const base = input.isDefault
            ? state.templates.map((t) => ({ ...t, isDefault: false }))
            : state.templates;
          return { templates: ensureOneDefault([...base, nextItem]) };
        }),

      updateTemplate: (id, patch) =>
        set((state) => {
          const next = state.templates.map((t) => {
            if (t.id === id) return { ...t, ...patch };
            return patch.isDefault ? { ...t, isDefault: false } : t;
          });
          return { templates: ensureOneDefault(next) };
        }),

      deleteTemplate: (id) =>
        set((state) => {
          const filtered = state.templates.filter((t) => t.id !== id);
          return { templates: ensureOneDefault(filtered) };
        }),

      setDefaultTemplate: (id) =>
        set((state) => ({
          templates: ensureOneDefault(
            state.templates.map((t) => ({ ...t, isDefault: t.id === id })),
          ),
        })),
    }),
    {
      name: "onetrace-barcode-templates-v1",
    },
  ),
);

export function getDefaultBarcodeTemplate(templates: BarcodeLabelTemplate[]): BarcodeLabelTemplate {
  return templates.find((t) => t.isDefault) ?? templates[0] ?? DEFAULT_BARCODE_TEMPLATE;
}
