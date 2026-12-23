import api from "@/core/api/axios";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import {
  applyDropdownListParam,
  parseListApiPage,
  resolveDropdownListPages,
} from "@/shared/utils/list-dropdown-fetch.util";
import { INVENTORY_SETTINGS_PATHS } from "./inventory-settings.paths";
import type {
  BarcodeFormat,
  InventorySettings,
  InventorySettingsWritePayload,
  InventoryUniqueField,
  LabourRate,
  LabourRateCreatePayload,
  LabourRateListResponse,
  LabourRateUpdatePayload,
} from "../types/inventory-settings.types";

export const INVENTORY_UNIQUE_FIELDS: readonly InventoryUniqueField[] = [
  "name",
  "id",
  "sku",
  "upc",
];

export const BARCODE_FORMATS: readonly BarcodeFormat[] = ["code128", "ean13", "upca", "qr"];

export const DEFAULT_INVENTORY_SETTINGS: InventorySettings = {
  id: null,
  enable_stock_tracking: true,
  allow_negative_stock: false,
  notify_reorder_level: true,
  quantity_decimal_places: 2,
  default_dimension_unit: "cm",
  default_weight_unit: "kg",
  unique_fields: ["name"],
  enable_barcode: false,
  barcode_field: null,
  barcode_format: "code128",
  quote_prefix: "QT-",
  quote_validity_days: 30,
  default_markup_percent: 0,
  default_labour_rate: null,
  quote_terms: "",
};

function pickBool(raw: unknown, fallback: boolean): boolean {
  return typeof raw === "boolean" ? raw : fallback;
}

function pickNumber(raw: unknown, fallback: number): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  return raw != null && raw !== "" && Number.isFinite(n) ? n : fallback;
}

function pickOptionalId(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function pickString(raw: unknown, fallback: string): string {
  return typeof raw === "string" ? raw : fallback;
}

function pickOneOf<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === "string" && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

/** Keeps the barcode field inside `unique_fields` so the pair can never drift apart. */
export function normalizeInventorySettings(input: InventorySettings): InventorySettings {
  const unique = INVENTORY_UNIQUE_FIELDS.filter((f) => input.unique_fields.includes(f));
  const barcodeField = input.barcode_field;
  if (barcodeField && !unique.includes(barcodeField)) unique.push(barcodeField);
  return { ...input, unique_fields: unique };
}

/** Builds the write payload for `PUT inventorysettings/itemmanage/{id}/`. */
export function toInventorySettingsWritePayload(settings: InventorySettings): InventorySettingsWritePayload {
  const normalized = normalizeInventorySettings(settings);
  return {
    enable_stock_tracking: normalized.enable_stock_tracking,
    allow_negative_stock: normalized.enable_stock_tracking ? normalized.allow_negative_stock : false,
    notify_reorder_level: normalized.enable_stock_tracking ? normalized.notify_reorder_level : false,
    enable_barcode: normalized.enable_barcode,
    barcode_field: normalized.enable_barcode ? normalized.barcode_field : null,
    barcode_format: normalized.barcode_format,
    default_dimension_unit: normalized.default_dimension_unit,
    default_weight_unit: normalized.default_weight_unit,
    default_labour_rate: normalized.default_labour_rate ?? null,
    quantity_decimal_places: Math.max(0, Math.min(4, Math.floor(normalized.quantity_decimal_places))),
    unique_fields: normalized.unique_fields,
  };
}

function mapSettingsFromApi(raw: Record<string, unknown>): InventorySettings {
  const d = DEFAULT_INVENTORY_SETTINGS;
  const uniqueRaw = Array.isArray(raw.unique_fields) ? raw.unique_fields : d.unique_fields;
  const barcodeRaw = raw.barcode_field;
  const labourRaw = raw.default_labour_rate;
  return normalizeInventorySettings({
    id: pickOptionalId(raw.id),
    organization: pickOptionalId(raw.organization),
    created_at: typeof raw.created_at === "string" ? raw.created_at : null,
    modified_at: typeof raw.modified_at === "string" ? raw.modified_at : null,
    enable_stock_tracking: pickBool(raw.enable_stock_tracking, d.enable_stock_tracking),
    allow_negative_stock: pickBool(raw.allow_negative_stock, d.allow_negative_stock),
    notify_reorder_level: pickBool(raw.notify_reorder_level, d.notify_reorder_level),
    quantity_decimal_places: pickNumber(raw.quantity_decimal_places, d.quantity_decimal_places),
    default_dimension_unit: pickOneOf(
      raw.default_dimension_unit,
      ["cm", "mm", "m", "in", "ft"] as const,
      d.default_dimension_unit as "cm",
    ),
    default_weight_unit: pickOneOf(
      raw.default_weight_unit,
      ["kg", "g", "lb"] as const,
      d.default_weight_unit as "kg",
    ),
    unique_fields: INVENTORY_UNIQUE_FIELDS.filter((f) => uniqueRaw.includes(f)),
    enable_barcode: pickBool(raw.enable_barcode, d.enable_barcode),
    barcode_field:
      typeof barcodeRaw === "string" && (INVENTORY_UNIQUE_FIELDS as readonly string[]).includes(barcodeRaw)
        ? (barcodeRaw as InventoryUniqueField)
        : null,
    barcode_format: pickOneOf(raw.barcode_format, BARCODE_FORMATS, d.barcode_format),
    quote_prefix: pickString(raw.quote_prefix, d.quote_prefix),
    quote_validity_days: pickNumber(raw.quote_validity_days, d.quote_validity_days),
    default_markup_percent: pickNumber(raw.default_markup_percent, d.default_markup_percent),
    default_labour_rate:
      labourRaw != null && labourRaw !== "" && Number.isFinite(Number(labourRaw)) ? Number(labourRaw) : null,
    quote_terms: pickString(raw.quote_terms, d.quote_terms),
  });
}

function extractSettingsRecord(raw: unknown): Record<string, unknown> | null {
  if (Array.isArray(raw)) {
    const first = raw[0];
    return first && typeof first === "object" ? (first as Record<string, unknown>) : null;
  }
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
}

/** `GET inventorysettings/itemmanage/` — falls back to defaults when nothing is saved yet. */
export async function fetchInventorySettings(): Promise<InventorySettings> {
  const { data } = await api.get<ApiEnvelope<Record<string, unknown> | Record<string, unknown>[] | null>>(
    INVENTORY_SETTINGS_PATHS.itemManage,
    { skipErrorToast: true },
  );
  if (data && typeof data.success === "boolean") {
    assertApiSuccess(data);
  }
  const record = extractSettingsRecord(data?.data ?? data);
  return record ? mapSettingsFromApi(record) : { ...DEFAULT_INVENTORY_SETTINGS, id: null };
}

/** `PUT inventorysettings/itemmanage/{id}/` — updates the organization's inventory settings. */
export async function saveInventorySettings(settings: InventorySettings): Promise<InventorySettings> {
  const payload = toInventorySettingsWritePayload(settings);
  const url =
    settings.id != null
      ? INVENTORY_SETTINGS_PATHS.itemManageById(settings.id)
      : INVENTORY_SETTINGS_PATHS.itemManage;
  const { data } = await api.put<ApiEnvelope<Record<string, unknown>>>(
    url,
    payload,
    { skipErrorToast: true },
  );
  if (data && typeof data.success === "boolean") {
    assertApiSuccess(data);
  }
  const record = extractSettingsRecord(data?.data ?? data);
  const saved = record ? mapSettingsFromApi(record) : { ...settings, ...payload };
  return {
    ...saved,
    quote_prefix: settings.quote_prefix,
    quote_validity_days: settings.quote_validity_days,
    default_markup_percent: settings.default_markup_percent,
    quote_terms: settings.quote_terms,
  };
}

function toLabourRateWritePayload(
  body: LabourRateCreatePayload | LabourRateUpdatePayload,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof body.name === "string") out.name = body.name.trim();
  if (body.rate !== undefined && body.rate !== null) out.rate = Number(body.rate);
  if (typeof body.rate_unit === "string") out.rate_unit = body.rate_unit;
  if (body.base_pay_per_hour !== undefined) {
    out.base_pay_per_hour = body.base_pay_per_hour != null ? Number(body.base_pay_per_hour) : null;
  }
  if (body.benefit_cost_per_hour_type !== undefined) {
    out.benefit_cost_per_hour_type = body.benefit_cost_per_hour_type ?? null;
  }
  if (body.benefit_cost_per_hour !== undefined) {
    out.benefit_cost_per_hour = body.benefit_cost_per_hour != null ? Number(body.benefit_cost_per_hour) : null;
  }
  if (body.margin_cost_per_hour_type !== undefined) {
    out.margin_cost_per_hour_type = body.margin_cost_per_hour_type ?? null;
  }
  if (body.margin_cost_per_hour !== undefined) {
    out.margin_cost_per_hour = body.margin_cost_per_hour != null ? Number(body.margin_cost_per_hour) : null;
  }
  if (body.other_charges_per_hour_type !== undefined) {
    out.other_charges_per_hour_type = body.other_charges_per_hour_type ?? null;
  }
  if (body.other_charges_per_hour !== undefined) {
    out.other_charges_per_hour = body.other_charges_per_hour != null ? Number(body.other_charges_per_hour) : null;
  }
  if (body.client_charge_per_hour !== undefined) {
    out.client_charge_per_hour = body.client_charge_per_hour != null ? Number(body.client_charge_per_hour) : null;
  }
  if (body.description !== undefined) {
    out.description = typeof body.description === "string" ? body.description.trim() || null : null;
  }
  if (typeof body.is_default === "boolean") out.is_default = body.is_default;
  if (typeof body.is_active === "boolean") out.is_active = body.is_active;
  return out;
}

export type LabourRateListFilters = {
  search?: string;
  is_active?: boolean;
  dropdown?: boolean;
};

export async function fetchLabourRatesPage(
  page = 1,
  pageSize = 20,
  filters?: LabourRateListFilters,
): Promise<{ items: LabourRate[]; pagination: LabourRateListResponse["pagination"] }> {
  const params: Record<string, string | number | boolean> = { page, page_size: pageSize };
  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (typeof filters?.is_active === "boolean") params.is_active = String(filters.is_active);
  applyDropdownListParam(params, filters?.dropdown);

  return resolveDropdownListPages({
    dropdown: filters?.dropdown,
    fetchFirst: async () => {
      const { data } = await api.get<LabourRateListResponse>(INVENTORY_SETTINGS_PATHS.labourRates, { params });
      return parseListApiPage(data, pageSize);
    },
  });
}

export async function fetchLabourRate(id: number | string): Promise<LabourRate> {
  const { data } = await api.get<ApiEnvelope<LabourRate>>(INVENTORY_SETTINGS_PATHS.labourRate(id));
  assertApiSuccess(data);
  return data.data;
}

export async function createLabourRate(body: LabourRateCreatePayload): Promise<LabourRate> {
  const { data } = await api.post<ApiEnvelope<LabourRate>>(
    INVENTORY_SETTINGS_PATHS.labourRates,
    toLabourRateWritePayload(body),
  );
  assertApiSuccess(data);
  return data.data;
}

export async function updateLabourRate(id: number | string, body: LabourRateUpdatePayload): Promise<LabourRate> {
  const { data } = await api.patch<ApiEnvelope<LabourRate>>(
    INVENTORY_SETTINGS_PATHS.labourRate(id),
    toLabourRateWritePayload(body),
  );
  assertApiSuccess(data);
  return data.data;
}

export async function deleteLabourRate(id: number | string): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<unknown>>(INVENTORY_SETTINGS_PATHS.labourRate(id));
  assertApiSuccess(data);
}
