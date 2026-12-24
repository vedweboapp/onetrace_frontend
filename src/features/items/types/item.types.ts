import type { ProjectPagination } from "@/features/projects/types/project.types";

export type ItemUserRef = {
  id: number;
  email: string;
  username: string;
};

export type ItemComponentRef = {
  id?: number;
  child_item: number;
  quantity: number;
  is_deleted?: boolean;
};

/** Expanded installation type on item read responses. */
export type ItemInstallationTypeRef = {
  id: number;
  installation_type?: string | null;
  name?: string | null;
  bg_color?: string | null;
  bg_colour?: string | null;
  text_color?: string | null;
  text_colour?: string | null;
};

export type ItemUnitTypeRef = {
  id: number;
  name?: string | null;
  short_form?: string | null;
};

export type ItemAttachment = {
  id?: number;
  /** Absolute or relative media URL from the API. */
  file?: string | null;
  file_name?: string | null;
  file_size?: number | null;
  content_type_value?: string | null;
  /** Legacy aliases */
  attachment?: string | null;
  file_url?: string | null;
  url?: string | null;
  created_at?: string | null;
  modified_at?: string | null;
};

export type InstallationCostType = "fixed_amount" | "rate_per_hr";
export type DimensionUnit = "cm" | "mm" | "m" | "in" | "ft";
export type WeightUnit = "kg" | "g" | "lb";
/** Catalog kind: physical goods vs service (replaces separate labour catalog in quotes). */
export type ItemType = "goods" | "service";

export type Item = {
  id: number;
  components?: ItemComponentRef[];
  created_by: ItemUserRef | null;
  modified_by: ItemUserRef | null;
  created_at: string;
  modified_at: string;
  deleted_at?: string | null;
  is_deleted?: boolean;

  name: string;
  sku?: string | null;
  /** `goods` (default) or `service`. */
  item_type?: ItemType | string | null;
  quantity?: number | null;
  reorder_quantity?: number | null;
  is_composite: boolean;
  cost_price?: string | number | null;
  /**
   * Default markup % over cost (API key). Quote lines may increase above this
   * but must not reduce below it.
   */
  default_markup?: string | number | null;
  /** Legacy read alias for `default_markup`. */
  markup?: string | number | null;
  selling_price?: string | number | null;

  is_active?: boolean;
  deleted_by?: unknown;
  organization?: number;
  group?: number | null;
  installation_type?: number | ItemInstallationTypeRef | null;
  unit_type?: number | ItemUnitTypeRef | null;
  installation_cost?: string | number | null;
  installation_cost_type?: InstallationCostType | string | null;
  /** Hours needed to install this composite item. */
  installation_hours?: string | number | null;
  // Fulfilment / dimensions (backend expects separate fields)
  length?: string | number | null;
  width?: string | number | null;
  height?: string | number | null;
  // Legacy (older frontend stored dimensions as a single string)
  dimensions?: string | null;
  /** Write/legacy read key. */
  dimensions_unit?: DimensionUnit | string | null;
  /** Current API read key (singular). */
  dimension_unit?: DimensionUnit | string | null;
  weight?: string | number | null;
  weight_unit?: WeightUnit | string | null;
  upc?: string | null;
  purchase_tax_code?: number | { id: number; code?: string | null; name?: string | null; rate?: string | number | null } | null;
  sales_tax_code?: number | { id: number; code?: string | null; name?: string | null; rate?: string | number | null } | null;
  front_view?: string | null;
  rear_view?: string | null;
  other_images?: Array<string | { id?: number; url?: string; image?: string; file?: string; file_url?: string }> | null;
  attachments?: ItemAttachment[] | null;
  /** Linked vendor ids (write/read). */
  vendor_ids?: number[] | null;
  /** Expanded vendor refs when the API returns nested objects. */
  vendors?: Array<number | ItemVendorRef> | null;
  /** Current API read key for expanded vendors. */
  vendor_details?: ItemVendorRef[] | null;
} & Partial<LabourItemFields<string | number | null>>;

export type LabourChargeType = "percentage" | "fixed";

export type ItemLabourRateRef = {
  id: number;
  name?: string | null;
  rate?: string | number | null;
  rate_unit?: string | null;
};

/** Labour (`item_type: "service"`) pricing fields — read as strings/numbers, written as numbers. */
export type LabourItemFields<N> = {
  labour_rate?: number | ItemLabourRateRef | null;
  base_pay_per_hour: N;
  benefit_cost_per_hour_type: LabourChargeType | string | null;
  benefit_cost_per_hour: N;
  other_charges_per_hour_type: LabourChargeType | string | null;
  other_charges_per_hour: N;
  margin_cost_per_hour_type: LabourChargeType | string | null;
  margin_cost_per_hour: N;
  client_charge_per_hour: N;
};

export type LabourItemWritePayload = {
  name: string;
  item_type: "service";
  is_composite?: false;
  labour_rate?: number | null;
  installation_hours: number | null;
  base_pay_per_hour: number | null;
  benefit_cost_per_hour_type: LabourChargeType;
  benefit_cost_per_hour: number | null;
  other_charges_per_hour_type: LabourChargeType;
  other_charges_per_hour: number | null;
  margin_cost_per_hour_type: LabourChargeType;
  margin_cost_per_hour: number | null;
  client_charge_per_hour: number | null;
};

export type ItemVendorRef = {
  id: number;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  organization?: number | null;
};

export type ItemCreatePayload = {
  name: string;
  sku: string;
  upc?: string | null;
  purchase_tax_code?: number | null;
  sales_tax_code?: number | null;
  front_view?: File | string | null;
  rear_view?: File | string | null;
  other_images?: File[] | null;
  item_type?: ItemType;
  is_composite: boolean;
  quantity: number;
  cost_price: number;
  /** Default catalog markup % (preferred write key). */
  default_markup?: number;
  /** Legacy write alias; prefer `default_markup`. */
  markup?: number;
  selling_price: number;
  reorder_quantity?: number;
  group?: number;
  installation_type?: number;
  unit_type?: number;
  installation_cost?: number;
  installation_cost_type?: InstallationCostType;
  installation_hours?: number | null;
  // Fulfilment / dimensions
  length?: number | null;
  width?: number | null;
  height?: number | null;
  // Legacy
  dimensions?: string;
  dimensions_unit?: DimensionUnit | null;
  weight?: number;
  weight_unit?: WeightUnit;
  components?: ItemComponentRef[];
  attachments?: Array<{ id: number; is_deleted?: boolean }>;
  vendor_ids?: number[];
};

export type ItemUpdatePayload = Partial<ItemCreatePayload> | Partial<LabourItemWritePayload>;

export type ItemListResponse = {
  success: boolean;
  message: string;
  data: Item[];
  pagination: ProjectPagination;
};

