import type { ApiEnvelope } from "@/core/types/api.types";
import type { DimensionUnit, WeightUnit } from "@/features/items/types/item.types";

/** Item fields that can be enforced as unique across the catalogue. */
export type InventoryUniqueField = "name" | "sku" | "upc" | "ean" | "mpn" | "isbn";

export type BarcodeFormat = "code128" | "ean13" | "upca" | "qr";

export type InventorySettingsWritePayload = {
  enable_stock_tracking: boolean;
  allow_negative_stock: boolean;
  notify_reorder_level: boolean;
  quantity_decimal_places: number;
  default_dimension_unit: DimensionUnit;
  default_weight_unit: WeightUnit;

  unique_fields: InventoryUniqueField[];
  enable_barcode: boolean;
  /** Must also be listed in `unique_fields` when `enable_barcode` is true. */
  barcode_field: InventoryUniqueField | null;
  barcode_format: BarcodeFormat;

  quote_prefix: string;
  quote_validity_days: number;
  default_markup_percent: number;
  default_labour_rate: number | null;
  quote_terms: string;
};

export type InventorySettings = InventorySettingsWritePayload & {
  id?: number | null;
  organization?: number | null;
  created_at?: string | null;
  modified_at?: string | null;
};

export type InventorySettingsResponse = ApiEnvelope<InventorySettings | InventorySettings[] | null>;

export type LabourRateUnit = "per_hour" | "per_day" | "fixed";

export type LabourRateUserRef = {
  id: number;
  email?: string;
  username?: string;
};

export type LabourRate = {
  id: number;
  name: string;
  rate: string | number;
  rate_unit: LabourRateUnit | string;
  description?: string | null;
  is_default?: boolean;
  is_active: boolean;
  created_by?: LabourRateUserRef | null;
  modified_by?: LabourRateUserRef | null;
  created_at?: string;
  modified_at?: string | null;
  organization?: number | null;
};

export type LabourRateCreatePayload = {
  name: string;
  rate: number;
  rate_unit: LabourRateUnit;
  description?: string | null;
  is_default?: boolean;
  is_active?: boolean;
};

export type LabourRateUpdatePayload = Partial<LabourRateCreatePayload>;

export type LabourRateWritePayload = LabourRateUpdatePayload;

export type LabourRatePagination = {
  total_records: number;
  total_pages: number;
  current_page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
};

export type LabourRateListResponse = {
  success: boolean;
  message: string;
  data: LabourRate[];
  pagination: LabourRatePagination;
};
