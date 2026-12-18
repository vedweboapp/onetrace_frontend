import api from "@/core/api/axios";
import type { Template, TemplateCategory } from "../types/template.types";
import { parseListApiPage } from "@/shared/utils/list-dropdown-fetch.util";

// ─── API helpers ──────────────────────────────────────────────────────────────

/**
 * Normalise response envelope – backend may return:
 *   { success: true, data: Template | Template[] }
 *   or the raw object / array directly.
 */
function unwrap<T>(response: unknown): T {
  if (response && typeof response === "object") {
    const r = response as Record<string, unknown>;
    if ("data" in r && r.data !== undefined) return r.data as T;
  }
  return response as T;
}

function normalizeTemplate(raw: unknown): Template {
  if (!raw || typeof raw !== "object") return raw as Template;
  const item = raw as Record<string, unknown>;
  const name = (item.name as string) || (item.template_name as string) || "";
  const module =
    (item.module as string) ||
    (item.module_name as string) ||
    (item.category as string) ||
    "";
  const formValue = item.dynamic_form ?? item.form;
  const formObject =
    formValue && typeof formValue === "object" && !Array.isArray(formValue)
      ? formValue as Record<string, unknown>
      : null;
  const asFormId = (value: unknown): string | number | null =>
    typeof value === "string" || typeof value === "number" ? value : null;
  const dynamicFormId = asFormId(formObject?.id);
  const dynamicForm =
    dynamicFormId === null
      ? null
      : {
          id: dynamicFormId,
          ...(typeof formObject?.name === "string" ? { name: formObject.name } : {}),
        };
  const form_id =
    dynamicFormId ??
    asFormId(formValue) ??
    asFormId(item.form_id) ??
    asFormId(item.formId);
  const dynamic_form = dynamicForm ?? form_id;
  return {
    ...item,
    name,
    template_name: (item.template_name as string) || name,
    module,
    module_name: (item.module_name as string) || module,
    category: (item.category as string) || module,
    form_id,
    dynamic_form,
  } as Template;
}

// ─── GET /settings/templates ──────────────────────────────────────────────────
export async function getTemplates(filters?: {
  search?: string;
  category?: TemplateCategory | string;
  module?: string;
  dynamicFormId?: string | number;
  page?: number;
  pageSize?: number;
}): Promise<{
  items: Template[];
  pagination: {
    current_page: number;
    total_pages: number;
    total_records: number;
    page_size: number;
  };
}> {
  const page = filters?.page ?? 1;
  const pageSize = filters?.pageSize ?? 20;
  const params: Record<string, string | number> = {
    page,
    page_size: pageSize,
  };
  if (filters?.search) params.search = filters.search;
  if (filters?.category && filters.category !== "all") params.category = filters.category;
  if (filters?.module) {
    params.module_name = filters.module;
  }
  if (filters?.dynamicFormId != null) {
    params.dynamic_form = filters.dynamicFormId;
  }

  const { data } = await api.get("settings/templates/", { params, skipErrorToast: true });
  const parsed = Array.isArray(data)
    ? { items: data, pagination: { next: null, previous: null } }
    : parseListApiPage<unknown>(data, pageSize);
  const response = data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : {};
  const payload = response.data && typeof response.data === "object"
    ? (response.data as Record<string, unknown>)
    : {};
  const paginationData =
    (response.pagination as Record<string, unknown> | undefined) ??
    (payload.pagination as Record<string, unknown> | undefined) ??
    {};
  const readNumber = (...values: unknown[]): number | undefined => {
    const value = values.find((candidate) => typeof candidate === "number" && Number.isFinite(candidate));
    return typeof value === "number" ? value : undefined;
  };
  const totalRecords =
    readNumber(
      paginationData.total_records,
      paginationData.count,
      payload.total_records,
      payload.count,
      response.total_records,
      response.count,
    ) ??
    (parsed.pagination.next
      ? Math.max(page * pageSize + 1, parsed.items.length + 1)
      : (page - 1) * pageSize + parsed.items.length);
  const totalPages =
    readNumber(paginationData.total_pages, payload.total_pages, response.total_pages) ??
    Math.max(page, Math.ceil(totalRecords / pageSize));
  const currentPage =
    readNumber(paginationData.current_page, payload.current_page, response.current_page) ?? page;

  return {
    items: parsed.items.map(normalizeTemplate),
    pagination: {
      current_page: currentPage,
      total_pages: totalPages,
      total_records: totalRecords,
      page_size: readNumber(paginationData.page_size, payload.page_size, response.page_size) ?? pageSize,
    },
  };
}

// ─── GET /settings/templates/:id ─────────────────────────────────────────────
export async function getTemplateById(id: string): Promise<Template | null> {
  try {
    const { data } = await api.get(`settings/templates/${id}`, { skipErrorToast: true });
    const result = unwrap<Template>(data);
    return result ? normalizeTemplate(result) : null;
  } catch {
    return null;
  }
}

// ─── POST /settings/templates ─────────────────────────────────────────────────
export async function createTemplate(formData: FormData): Promise<Template> {
  const mod = (formData.get("module_name") || formData.get("module") || "").toString().toLowerCase().trim();
  if (mod !== "project_forms") {
    formData.delete("form_id");
  }
  const { data } = await api.post("settings/templates", formData);
  return normalizeTemplate(unwrap<Template>(data));
}

// ─── PUT /settings/templates/:id ─────────────────────────────────────────────
export async function updateTemplate(id: string, formData: FormData): Promise<Template> {
  const mod = (formData.get("module_name") || formData.get("module") || "").toString().toLowerCase().trim();
  if (mod !== "project_forms") {
    formData.delete("form_id");
  }
  const { data } = await api.put(`settings/templates/${id}`, formData);
  return normalizeTemplate(unwrap<Template>(data));
}

/**
 * Unified save: creates if no id, otherwise updates.
 */
export async function saveTemplate(
  formData: FormData,
  templateId?: string
): Promise<Template> {
  const id = templateId || (formData.get("id") as string | null);
  if (id) return updateTemplate(id, formData);
  return createTemplate(formData);
}

// ─── POST /settings/templates/:id/clone/ ─────────────────────────────────────
export async function cloneTemplate(id: string | number): Promise<Template> {
  const { data } = await api.post(`settings/templates/${id}/clone/`);
  return normalizeTemplate(unwrap<Template>(data));
}

// ─── DELETE /settings/templates/:id ──────────────────────────────────────────
export async function deleteTemplate(id: string): Promise<void> {
  await api.delete(`settings/templates/${id}`);
}

// ─── PATCH /settings/templates/:id — set is_primary ─────────────────────────
export async function setPrimaryTemplate(
  id: string,
  dynamicFormId?: string | number | null,
): Promise<Template> {
  const payload: { is_primary: true; dynamic_form_id?: string | number | null } = {
    is_primary: true,
  };
  if (dynamicFormId !== undefined) {
    payload.dynamic_form_id = dynamicFormId;
  }
  const { data } = await api.patch(`settings/templates/${id}/`, payload);
  return normalizeTemplate(unwrap<Template>(data));
}
