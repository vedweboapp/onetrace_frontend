import api from "@/core/api/axios";
import { assertApiSuccess, type ApiEnvelope } from "@/core/types/api.types";
import { INVENTORY_SETTINGS_PATHS } from "@/features/settings/inventory/api/inventory-settings.paths";
import type { BarcodeLabelTemplate, BarcodePageSize } from "@/features/items/store/barcode-templates.store";

export type LabelTemplateApiRecord = {
  id: number | string;
  name: string;
  label_type?: string | null;
  label_width_mm?: number | string | null;
  label_height_mm?: number | string | null;
  labels_per_row?: number | string | null;
  barcode_height_mm?: number | string | null;
  show_item_name?: boolean | null;
  show_barcode_value?: boolean | null;
  is_default?: boolean | null;
};

function labelTypeToPageSize(raw?: string | null): BarcodePageSize {
  const s = (raw ?? "").trim().toLowerCase();
  if (s.includes("letter")) return "letter";
  if (s.includes("roll") || s.includes("thermal") || s.includes("custom")) return "custom_label";
  return "a4";
}

function pageSizeToLabelType(pageSize: BarcodePageSize): string {
  if (pageSize === "letter") return "US Letter";
  if (pageSize === "custom_label") return "Roll Label";
  return "A4 Sheet";
}

function num(raw: number | string | null | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function fromApiLabelTemplate(raw: LabelTemplateApiRecord): BarcodeLabelTemplate {
  const pageSize = labelTypeToPageSize(raw.label_type);
  return {
    id: String(raw.id),
    name: raw.name?.trim() || "Label Template",
    pageSize,
    cols: pageSize === "custom_label" ? 1 : Math.max(1, Math.round(num(raw.labels_per_row, 3))),
    labelWidthMm: num(raw.label_width_mm, 56),
    labelHeightMm: num(raw.label_height_mm, 33),
    barHeightMm: num(raw.barcode_height_mm, 17),
    showName: raw.show_item_name !== false,
    showValue: raw.show_barcode_value !== false,
    isDefault: Boolean(raw.is_default),
  };
}

export function toApiLabelTemplatePayload(
  input: Partial<Omit<BarcodeLabelTemplate, "id">>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (input.name !== undefined) out.name = input.name.trim();
  if (input.pageSize !== undefined) out.label_type = pageSizeToLabelType(input.pageSize);
  if (input.labelWidthMm !== undefined) out.label_width_mm = Number(input.labelWidthMm);
  if (input.labelHeightMm !== undefined) out.label_height_mm = Number(input.labelHeightMm);
  if (input.cols !== undefined) out.labels_per_row = input.pageSize === "custom_label" ? 1 : Number(input.cols);
  if (input.barHeightMm !== undefined) out.barcode_height_mm = Number(input.barHeightMm);
  if (input.showName !== undefined) out.show_item_name = Boolean(input.showName);
  if (input.showValue !== undefined) out.show_barcode_value = Boolean(input.showValue);
  if (input.isDefault !== undefined) out.is_default = Boolean(input.isDefault);
  return out;
}

export async function fetchLabelTemplates(): Promise<BarcodeLabelTemplate[]> {
  const { data } = await api.get<ApiEnvelope<LabelTemplateApiRecord[]>>(
    INVENTORY_SETTINGS_PATHS.labelTemplates,
  );
  assertApiSuccess(data);
  const list = Array.isArray(data.data) ? data.data : [];
  return list.map(fromApiLabelTemplate);
}

export async function createLabelTemplateApi(
  input: Omit<BarcodeLabelTemplate, "id">,
): Promise<BarcodeLabelTemplate> {
  const { data } = await api.post<ApiEnvelope<LabelTemplateApiRecord>>(
    INVENTORY_SETTINGS_PATHS.labelTemplates,
    toApiLabelTemplatePayload(input),
  );
  assertApiSuccess(data);
  return fromApiLabelTemplate(data.data);
}

export async function updateLabelTemplateApi(
  id: string,
  patch: Partial<Omit<BarcodeLabelTemplate, "id">>,
): Promise<BarcodeLabelTemplate> {
  const { data } = await api.patch<ApiEnvelope<LabelTemplateApiRecord>>(
    INVENTORY_SETTINGS_PATHS.labelTemplate(id),
    toApiLabelTemplatePayload(patch),
  );
  assertApiSuccess(data);
  return fromApiLabelTemplate(data.data);
}

export async function deleteLabelTemplateApi(id: string): Promise<void> {
  await api.delete(INVENTORY_SETTINGS_PATHS.labelTemplate(id));
}
