import api from "@/core/api/axios";
import { ApiBusinessError } from "@/core/errors/api-business-error";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import type { EntityAttachmentWriteRef } from "@/shared/attachments/entity-attachment.types";
import { updateEntityAttachments } from "@/shared/attachments/update-entity-attachments.util";
import { fetchAllEntityIds } from "@/shared/mass-actions";
import type { Job, JobListResponse } from "@/features/jobs/types/job.types";
import { resolveDropdownListPages, parseListApiPage } from "@/shared/utils/list-dropdown-fetch.util";
import { QUOTATION_PATHS } from "./quotation.paths";
import { QUOTE_CATEGORY } from "../constants/quotation-category";
import type {
  ProjectLevelForQuotation,
  QuotationCreatePayload,
  QuotationDetail,
  QuotationListItem,
  QuotationListResponse,
  QuotationLevelRef,
  QuotationUpdatePayload,
  WorkspaceUserRow,
} from "../types/quotation.types";

function normalizeQuotationWriteBody(body: QuotationUpdatePayload): QuotationUpdatePayload {
  if (!("additional_customer_contact" in body)) return body;

  const raw = body.additional_customer_contact as unknown;
  let additional_customer_contact: number[] = [];
  if (Array.isArray(raw)) {
    const seen = new Set<number>();
    for (const item of raw) {
      const id = typeof item === "number" ? item : Number.parseInt(String(item), 10);
      if (Number.isFinite(id) && id > 0 && !seen.has(id)) {
        seen.add(id);
        additional_customer_contact.push(id);
      }
    }
  } else if (typeof raw === "number" && raw > 0) {
    additional_customer_contact = [raw];
  }
  return { ...body, additional_customer_contact };
}

function assertEnvelopeSuccess(envelope: { success: boolean; message?: string }) {
  if (!envelope.success) {
    const msg = typeof envelope.message === "string" ? envelope.message : "Request failed";
    throw new ApiBusinessError(msg);
  }
}

export type QuotationListFilters = {
  search?: string;
  is_active?: boolean;
  customer?: number;
  site?: number;
  project?: number;
  /** Filter quotes linked to a supplier / vendor submission. */
  vendor?: number;
  status?: string;
  /** `servicequote` | `projectquote` — omit for all categories. */
  quote_category?: string;
};

export async function fetchQuotationsPage(
  page = 1,
  pageSize = 20,
  filters?: QuotationListFilters,
): Promise<{ items: QuotationListItem[]; pagination: QuotationListResponse["pagination"] }> {
  const params: Record<string, string | number | boolean> = {
    page,
    page_size: pageSize,
  };
  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (typeof filters?.is_active === "boolean") params.is_active = filters.is_active;
  if (typeof filters?.customer === "number" && filters.customer > 0) params.customer = filters.customer;
  if (typeof filters?.site === "number" && filters.site > 0) params.site = filters.site;
  if (typeof filters?.project === "number" && filters.project > 0) params.project = filters.project;
  if (typeof filters?.vendor === "number" && filters.vendor > 0) params.vendor = filters.vendor;
  if (filters?.status?.trim()) params.status = filters.status.trim();
  if (filters?.quote_category?.trim()) params.quote_category = filters.quote_category.trim();

  const { data } = await api.get<QuotationListResponse>(QUOTATION_PATHS.list, { params });
  return parseListApiPage(data, pageSize);
}

export async function fetchAllQuotationIds(filters?: QuotationListFilters): Promise<number[]> {
  return fetchAllEntityIds((page, pageSize) => fetchQuotationsPage(page, pageSize, filters));
}

export type FetchQuotationOptions = {
  include?: string | string[];
  params?: Record<string, string | number | boolean | null | undefined>;
};

export async function fetchQuotation(
  id: number,
  options?: FetchQuotationOptions,
): Promise<QuotationDetail> {
  const searchParams = new URLSearchParams();
  if (options?.params) {
    for (const [k, v] of Object.entries(options.params)) {
      if (v != null && v !== "") {
        searchParams.append(k, String(v));
      }
    }
  }
  if (Array.isArray(options?.include)) {
    options.include.forEach((inc) => searchParams.append("include", inc));
  } else if (typeof options?.include === "string") {
    if (options.include.includes("&")) {
      const parts = options.include.split("&");
      parts.forEach((p) => {
        const [k, v] = p.split("=");
        searchParams.append(k.replace(/^\?/, ""), v || "");
      });
    } else {
      searchParams.append("include", options.include);
    }
  }

  const qs = searchParams.toString();
  const url = qs ? `${QUOTATION_PATHS.detail(id)}?${qs}` : QUOTATION_PATHS.detail(id);

  const { data } = await api.get<ApiEnvelope<QuotationDetail>>(url);
  assertApiSuccess(data);
  return data.data;
}

export type QuotationTemplateOption = {
  id: number;
  name: string;
  [key: string]: unknown;
};

/**
 * Fetches templates configured for the quotations module from `settings/templates/?module_name=quotations&dropdown=true`
 */
export async function fetchQuotationTemplatesDropdown(): Promise<QuotationTemplateOption[]> {
  try {
    const { data } = await api.get("settings/templates", {
      params: {
        module_name: "quotations",
        dropdown: true,
      },
      skipErrorToast: true,
    });
    const items =
      (data && typeof data === "object" && "data" in data && Array.isArray((data as any).data))
        ? (data as any).data
        : Array.isArray(data)
        ? data
        : [];
    return items.map((item: any) => ({
      id: Number(item.id),
      name: item.name || item.template_name || `Template #${item.id}`,
      ...item,
    }));
  } catch (err) {
    console.warn("Failed to load quotation templates dropdown:", err);
    return [];
  }
}

export async function createQuotation(body: QuotationCreatePayload): Promise<QuotationDetail> {
  const payload = normalizeQuotationWriteBody(body);
  const { data } = await api.post<ApiEnvelope<QuotationDetail>>(QUOTATION_PATHS.list, payload);
  assertApiSuccess(data);
  return data.data;
}

/** Backend creates a draft quotation from the project (all levels / sections). */
export async function createQuotationFromProject(projectId: number): Promise<QuotationDetail> {
  const { data } = await api.post<ApiEnvelope<QuotationDetail>>(QUOTATION_PATHS.list, {
    project: projectId,
    select_all_levels: true,
    quote_category: QUOTE_CATEGORY.project,
  });
  assertApiSuccess(data);
  return data.data;
}

export async function updateQuotation(id: number, body: QuotationUpdatePayload): Promise<QuotationDetail> {
  const payload = normalizeQuotationWriteBody(body);
  const { data } = await api.patch<ApiEnvelope<QuotationDetail>>(QUOTATION_PATHS.detail(id), payload);
  assertApiSuccess(data);
  return data.data;
}

export type QuotationAttachmentWriteRef = EntityAttachmentWriteRef;

/**
 * Patch quotation attachments via multipart FormData.
 * - New files → repeated `attachments`
 * - Removals → repeated `deleted_attachment_ids`
 */
export async function updateQuotationAttachments(
  id: number,
  refs: EntityAttachmentWriteRef[],
  options?: { folderId?: number | null },
): Promise<QuotationDetail> {
  return updateEntityAttachments<QuotationDetail>(QUOTATION_PATHS.detail(id), refs, options);
}

/** Loads selectable levels for a project when composing a quotation. */
export async function fetchProjectLevelsForQuotation(projectId: number): Promise<QuotationLevelRef[]> {
  try {
    const { items } = await resolveDropdownListPages<ProjectLevelForQuotation>({
      dropdown: true,
      // Rarely >100 levels; larger page cuts page-2+ spam while still covering select-all.
      fetchAllPages: true,
      silent: true,
      fetchFirst: async () => {
        const { data } = await api.get(QUOTATION_PATHS.projectLevels(projectId), {
          skipErrorToast: true,
          params: { page_size: 100, dropdown: true },
        });
        return parseListApiPage<ProjectLevelForQuotation>(data, 100);
      },
    });
    return items
      .map((r) => ({ id: r.id, name: r.name }))
      .filter((r) => Number.isFinite(r.id) && r.id > 0 && typeof r.name === "string");
  } catch {
    return [];
  }
}

export async function fetchProjectLevelRowsForQuotation(projectId: number): Promise<ProjectLevelForQuotation[]> {
  try {
    const { items } = await resolveDropdownListPages<ProjectLevelForQuotation>({
      dropdown: true,
      fetchAllPages: true,
      silent: true,
      fetchFirst: async () => {
        const { data } = await api.get(QUOTATION_PATHS.projectLevels(projectId), {
          skipErrorToast: true,
          params: { page_size: 100, dropdown: true },
        });
        return parseListApiPage<ProjectLevelForQuotation>(data, 100);
      },
    });
    return items;
  } catch {
    return [];
  }
}

/** Attempts to create a new level (drawing) with only a name. */
export async function createProjectLevelForQuotation(
  projectId: number,
  body: { name: string; order?: number },
): Promise<ProjectLevelForQuotation | null> {
  const name = body.name.trim();
  if (!name) return null;
  try {
    const { data } = await api.post<ApiEnvelope<ProjectLevelForQuotation>>(QUOTATION_PATHS.projectLevels(projectId), {
      name,
      ...(typeof body.order === "number" ? { order: body.order } : {}),
    });
    assertApiSuccess(data);
    return data.data ?? null;
  } catch {
    return null;
  }
}

/** Optional; used to populate user role dropdowns when the route exists. */
export async function fetchWorkspaceUsers(): Promise<WorkspaceUserRow[]> {
  try {
    const { items } = await resolveDropdownListPages<WorkspaceUserRow>({
      dropdown: true,
      silent: true,
      fetchFirst: async () => {
        const { data } = await api.get("users/", {
          params: { page_size: 20, dropdown: true },
          skipErrorToast: true,
        });
        return parseListApiPage(data, 20);
      },
    });
    return items;
  } catch {
    /* route may be absent or named differently on the API */
  }
  return [];
}

export type QuotationExportType = "pdf" | "excel" | "csv" | "all";

const EXPORT_EXT: Record<QuotationExportType, string> = {
  pdf: "pdf",
  excel: "xlsx",
  csv: "csv",
  all: "zip",
};

function parseFilenameFromContentDisposition(header: string | undefined): string | null {
  if (!header || typeof header !== "string") return null;
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      return encoded[1].trim();
    }
  }
  const basic = /filename="([^"]+)"/i.exec(header);
  if (basic?.[1]) return basic[1].trim();
  const loose = /filename=([^;\s]+)/i.exec(header);
  if (loose?.[1]) return loose[1].replace(/^["']|["']$/g, "").trim();
  return null;
}

function defaultExportFilename(id: number, quoteName: string | undefined, type: QuotationExportType): string {
  const ext = EXPORT_EXT[type];
  const raw = quoteName?.trim() ?? "";
  const safe =
    raw.length > 0
      ? raw
          .replace(/[/\\?%*:|"<>]/g, "")
          .replace(/\s+/g, "-")
          .slice(0, 80) || `quotation-${id}`
      : `quotation-${id}`;
  return `${safe}.${ext}`;
}

/**
 * GET `quotations/:id/?type=pdf|excel|csv|all` — downloads the file (blob), not the usual JSON envelope.
 */
export async function exportQuotation(
  id: number,
  type: QuotationExportType,
  quoteName?: string,
): Promise<void> {
  const res = await api.get<Blob>(QUOTATION_PATHS.detail(id), {
    params: { type },
    responseType: "blob",
    skipErrorToast: true,
    headers: {
      Accept: "*/*",
    },
  });
  const blob = res.data;
  const rawContentType = res.headers["content-type"];
  const contentType = (typeof rawContentType === "string" ? rawContentType : "").toLowerCase();
  if (contentType.includes("application/json")) {
    const text = await blob.text();
    try {
      const parsed = JSON.parse(text) as { success?: boolean; message?: string };
      if (parsed && typeof parsed === "object") {
        const msg = typeof parsed.message === "string" ? parsed.message : "Export failed";
        throw new ApiBusinessError(msg);
      }
    } catch (e) {
      if (e instanceof ApiBusinessError) throw e;
    }
    throw new ApiBusinessError("Export failed");
  }

  const rawDisposition = res.headers["content-disposition"];
  const fromHeader = parseFilenameFromContentDisposition(
    typeof rawDisposition === "string" ? rawDisposition : undefined,
  );
  const filename = fromHeader ?? defaultExportFilename(id, quoteName, type);

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * GET `documents/quotations/:id/download-pdf` — downloads the quotation PDF document.
 */
export async function downloadQuotationPdf(
  id: number,
  quoteName?: string,
): Promise<void> {
  const res = await api.get<Blob>(QUOTATION_PATHS.downloadPdf(id), {
    responseType: "blob",
    skipErrorToast: true,
    headers: {
      Accept: "*/*",
    },
  });
  const blob = res.data;
  const rawContentType = res.headers["content-type"];
  const contentType = (typeof rawContentType === "string" ? rawContentType : "").toLowerCase();
  if (contentType.includes("application/json")) {
    const text = await blob.text();
    try {
      const parsed = JSON.parse(text) as {
        success?: boolean;
        message?: string;
        data?: { url?: string; file?: string };
        url?: string;
        file?: string;
      };
      if (parsed && typeof parsed === "object") {
        const fileUrl = parsed.data?.url || parsed.data?.file || parsed.url || parsed.file;
        if (fileUrl && typeof fileUrl === "string") {
          window.open(fileUrl, "_blank");
          return;
        }
        const msg = typeof parsed.message === "string" ? parsed.message : "Download failed";
        throw new ApiBusinessError(msg);
      }
    } catch (e) {
      if (e instanceof ApiBusinessError) throw e;
    }
    throw new ApiBusinessError("Download failed");
  }

  const rawDisposition = res.headers["content-disposition"];
  const fromHeader = parseFilenameFromContentDisposition(
    typeof rawDisposition === "string" ? rawDisposition : undefined,
  );
  const raw = quoteName?.trim() ?? "";
  const safe =
    raw.length > 0
      ? raw
          .replace(/[/\\?%*:|"<>]/g, "")
          .replace(/\s+/g, "-")
          .slice(0, 80) || `quotation-${id}`
      : `quotation-${id}`;
  const filename = fromHeader ?? `${safe}.pdf`;

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type SendQuotationPayload =
  | {
      notification_send_to: "client";
    }
  | {
      notification_send_to: "vendors";
      vendor_ids: number[];
    };

export async function sendQuotation(id: number, body?: SendQuotationPayload): Promise<void> {
  const { data } = await api.post<ApiEnvelope<unknown>>(QUOTATION_PATHS.send(id), body);
  assertApiSuccess(data);
}

function parseJobCreateResponse(data: ApiEnvelope<Job> | JobListResponse): Job {
  if ("pagination" in data && Array.isArray(data.data) && data.data[0]) {
    assertEnvelopeSuccess(data);
    return data.data[0];
  }
  assertApiSuccess(data as ApiEnvelope<Job>);
  return (data as ApiEnvelope<Job>).data;
}

export type CreateJobFromServiceQuotationPayload = {
  forms?: number[];
  checklists?: number[];
};

/** POST `quotations/:id/create-job/` — creates a service job from an approved quotation. */
export async function createJobFromServiceQuotation(
  quotationId: number,
  payload?: CreateJobFromServiceQuotationPayload,
): Promise<Job> {
  const { data } = await api.post<ApiEnvelope<Job> | JobListResponse>(
    QUOTATION_PATHS.createJob(quotationId),
    payload ?? {},
  );
  return parseJobCreateResponse(data);
}

export type CreatePurchaseOrderItemPayload = {
  composite_item: number;
  quantity: number;
  vendor: number;
  [key: string]: any;
};

export type CreatePurchaseOrderPayload = {
  items: CreatePurchaseOrderItemPayload[];
};

/** POST `quotations/:id/create-purchase-order/` — creates purchase order for selected quotation items. */
export async function createPurchaseOrderFromQuotation(
  quotationId: number,
  payload: CreatePurchaseOrderPayload,
): Promise<{ success: boolean; message?: string; data?: any }> {
  const { data } = await api.post<ApiEnvelope<any>>(QUOTATION_PATHS.createPurchaseOrder(quotationId), payload);
  return data;
}

export type UpdateQuotationItemsStatusPayload = {
  quotation_vendor_id: number;
  item_ids: number[];
  status: "approved" | "rejected";
};

export async function updateQuotationItemsStatus(
  quotationId: number,
  payload: UpdateQuotationItemsStatusPayload,
): Promise<ApiEnvelope<unknown>> {
  const { data } = await api.post<ApiEnvelope<unknown>>(
    QUOTATION_PATHS.updateItemStatus(quotationId),
    payload,
  );
  assertApiSuccess(data);
  return data;
}

export function parseVendorsList(input: any): any[] {
  if (!input) return [];
  let val = input;
  if (typeof val === "string") {
    try {
      val = JSON.parse(val);
    } catch {
      return [];
    }
  }
  if (Array.isArray(val)) {
    const valid = val.filter(
      (item) =>
        item &&
        typeof item === "object" &&
        (item.vendor != null || item.vendor_items != null || item.items != null || item.id != null),
    );
    if (valid.length > 0) return valid;
    return val;
  }
  if (typeof val === "object") {
    const directArray =
      (Array.isArray(val.vendors) && val.vendors) ||
      (Array.isArray(val.vendors_quote_details) && val.vendors_quote_details) ||
      (Array.isArray(val.vendor_quotations) && val.vendor_quotations) ||
      (Array.isArray(val.vendor_submissions) && val.vendor_submissions) ||
      (Array.isArray(val.quotation_vendors) && val.quotation_vendors) ||
      (Array.isArray(val.vendor_quotes) && val.vendor_quotes) ||
      (Array.isArray(val.vendor_responses) && val.vendor_responses) ||
      (Array.isArray(val.vendors_data) && val.vendors_data) ||
      (Array.isArray(val.data) && val.data) ||
      (Array.isArray(val.results) && val.results);

    if (directArray) {
      return parseVendorsList(directArray);
    }

    const candidate =
      val.vendors ??
      val.vendors_quote_details ??
      val.vendor_quotations ??
      val.vendor_submissions ??
      val.quotation_vendors ??
      val.vendor_quotes ??
      val.vendor_responses ??
      val.vendors_data ??
      val.data;

    if (candidate && candidate !== val) {
      return parseVendorsList(candidate);
    }
  }
  return [];
}

export async function fetchQuotationVendors(quotationId: number): Promise<any[]> {
  const endpoints = [
    { url: QUOTATION_PATHS.detail(quotationId), params: { include: "vendors" } },
    { url: `quotations/${quotationId}/vendor-quotations/`, params: undefined },
    { url: `quotations/${quotationId}/vendors/`, params: undefined },
    { url: `vendor-quotations/`, params: { quotation: quotationId } },
    { url: `quotation-vendors/`, params: { quotation: quotationId } },
    { url: `vendor-quotations/`, params: { quotation_id: quotationId } },
    { url: `quotation-vendors/`, params: { quotation_id: quotationId } },
    { url: QUOTATION_PATHS.detail(quotationId), params: undefined },
  ];

  for (const ep of endpoints) {
    try {
      const res = await api.get(ep.url, {
        params: ep.params,
        skipErrorToast: true,
      });
      const list = parseVendorsList(res.data);
      if (list.length > 0) {
        return list;
      }
    } catch {
      /* continue */
    }
  }

  return [];
}

