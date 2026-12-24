import { create } from "zustand";
import {
  createLabelTemplateApi,
  deleteLabelTemplateApi,
  fetchLabelTemplates,
  updateLabelTemplateApi,
} from "@/features/items/api/barcode-templates.api";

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
  loading: boolean;
  loaded: boolean;
  loadTemplates: (force?: boolean) => Promise<void>;
  addTemplate: (input: Omit<BarcodeLabelTemplate, "id">) => Promise<void>;
  updateTemplate: (id: string, patch: Partial<Omit<BarcodeLabelTemplate, "id">>) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  setDefaultTemplate: (id: string) => Promise<void>;
};

function ensureOneDefault(list: BarcodeLabelTemplate[]): BarcodeLabelTemplate[] {
  if (list.length === 0) return [DEFAULT_BARCODE_TEMPLATE];
  if (list.some((t) => t.isDefault)) return list;
  return list.map((t, i) => (i === 0 ? { ...t, isDefault: true } : t));
}

export const useBarcodeTemplatesStore = create<BarcodeTemplatesState>((set, get) => ({
  templates: [DEFAULT_BARCODE_TEMPLATE],
  loading: false,
  loaded: false,

  loadTemplates: async (force = false) => {
    if (get().loading || (get().loaded && !force)) return;
    set({ loading: true });
    try {
      const list = await fetchLabelTemplates();
      set({
        templates: list.length > 0 ? ensureOneDefault(list) : [DEFAULT_BARCODE_TEMPLATE],
        loaded: true,
      });
    } catch {
      set({ loaded: true });
    } finally {
      set({ loading: false });
    }
  },

  addTemplate: async (input) => {
    const created = await createLabelTemplateApi(input);
    set((state) => {
      const existing = state.templates.filter((t) => t.id !== DEFAULT_BARCODE_TEMPLATE.id);
      const base = created.isDefault ? existing.map((t) => ({ ...t, isDefault: false })) : existing;
      return { templates: ensureOneDefault([...base, created]), loaded: true };
    });
  },

  updateTemplate: async (id, patch) => {
    const updated = await updateLabelTemplateApi(id, patch);
    set((state) => {
      const next = state.templates.map((t) => {
        if (t.id === id) return updated;
        return updated.isDefault ? { ...t, isDefault: false } : t;
      });
      return { templates: ensureOneDefault(next) };
    });
  },

  deleteTemplate: async (id) => {
    await deleteLabelTemplateApi(id);
    set((state) => {
      const filtered = state.templates.filter((t) => t.id !== id);
      return { templates: ensureOneDefault(filtered) };
    });
  },

  setDefaultTemplate: async (id) => {
    const updated = await updateLabelTemplateApi(id, { isDefault: true });
    set((state) => ({
      templates: ensureOneDefault(
        state.templates.map((t) => (t.id === id ? updated : { ...t, isDefault: false })),
      ),
    }));
  },
}));

export function getDefaultBarcodeTemplate(templates: BarcodeLabelTemplate[]): BarcodeLabelTemplate {
  return templates.find((t) => t.isDefault) ?? templates[0] ?? DEFAULT_BARCODE_TEMPLATE;
}
