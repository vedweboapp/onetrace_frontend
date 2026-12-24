import api from "@/core/api/axios";
import { ApiBusinessError } from "@/core/errors/api-business-error";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import {
  applyDropdownListParam,
  resolveDropdownListPages,
  parseListApiPage,
} from "@/shared/utils/list-dropdown-fetch.util";
import { TAX_PATHS } from "./tax.paths";
import type {
  Tax,
  TaxCreatePayload,
  TaxListResponse,
  TaxUpdatePayload,
} from "../types/tax.types";

// function normalizeTax(raw: Tax & { name?: string; rate?: string | number }): Tax {
//   return {
//     ...raw,
//     tax_name: raw.tax_name ?? raw.name ?? "",
//     tax_percentage: raw.tax_percentage ?? (raw.rate !== undefined && raw.rate !== null ? String(raw.rate) : ""),
//   };
// }

function assertEnvelopeSuccess(envelope: { success: boolean; message?: string }) {
  if (!envelope.success) {
    const msg = typeof envelope.message === "string" ? envelope.message : "Request failed";
    throw new ApiBusinessError(msg);
  }
}

function normalizeTax(raw: Tax): Tax {
  const name = (raw.name ?? raw.tax_name ?? "").trim();
  const rate = raw.rate ?? raw.tax_percentage ?? "0.00";
  const tax_type =
    raw.tax_type === "purchase" || raw.tax_type === "sales" || raw.tax_type === "both"
      ? raw.tax_type
      : "both";
  return {
    ...raw,
    code: (raw.code ?? "").trim(),
    name,
    rate,
    tax_type,
    tax_name: name,
    tax_percentage: rate,
  };
}

function toTaxWritePayload(body: TaxCreatePayload | TaxUpdatePayload): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (typeof body.code === "string") out.code = body.code.trim().toUpperCase();
  if (typeof body.name === "string") out.name = body.name.trim();
  if (body.rate !== undefined && body.rate !== null) {
    const n = Number(body.rate);
    out.rate = Number.isFinite(n) ? n.toFixed(2) : String(body.rate).trim();
  }
  if (body.tax_type === "both" || body.tax_type === "purchase" || body.tax_type === "sales") {
    out.tax_type = body.tax_type;
  }
  if (typeof body.is_active === "boolean") {
    out.is_active = body.is_active;
  }
  return out;
}

export type TaxListFilters = {
  search?: string;
  is_active?: boolean;
  dropdown?: boolean;
};

export async function fetchTaxesPage(
  page = 1,
  pageSize = 20,
  filters?: TaxListFilters,
): Promise<{ items: Tax[]; pagination: TaxListResponse["pagination"] }> {
  const params: Record<string, string | number | boolean> = { page, page_size: pageSize };
  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (typeof filters?.is_active === "boolean") params.is_active = String(filters.is_active);
  applyDropdownListParam(params, filters?.dropdown);

  return resolveDropdownListPages({
    dropdown: filters?.dropdown,
    fetchFirst: async () => {
      const { data } = await api.get<TaxListResponse>(TAX_PATHS.list, { params });
      const parsed = parseListApiPage<Tax>(data, pageSize);
      return { ...parsed, items: parsed.items.map(normalizeTax) };
    },
  });
}

export async function fetchTax(id: number | string): Promise<Tax> {
  const { data } = await api.get<ApiEnvelope<Tax>>(TAX_PATHS.detail(id));
  assertApiSuccess(data);
  return normalizeTax(data.data);
}

export async function createTax(body: TaxCreatePayload): Promise<Tax> {
  const { data } = await api.post<ApiEnvelope<Tax>>(TAX_PATHS.list, toTaxWritePayload(body));
  assertApiSuccess(data);
  return normalizeTax(data.data);
}

export async function updateTax(id: number | string, body: TaxUpdatePayload): Promise<Tax> {
  const { data } = await api.patch<ApiEnvelope<Tax>>(TAX_PATHS.detail(id), toTaxWritePayload(body));
  assertApiSuccess(data);
  return normalizeTax(data.data);
}

export async function deleteTax(id: number | string): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<unknown>>(TAX_PATHS.detail(id));
  assertEnvelopeSuccess(data);
}
