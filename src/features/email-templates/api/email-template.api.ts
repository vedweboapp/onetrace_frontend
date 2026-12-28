import api from "@/core/api/axios";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import { applyDropdownListParam, parseListApiPage } from "@/shared/utils/list-dropdown-fetch.util";
import { DEFAULT_LIST_PAGE_SIZE } from "@/shared/utils/list-page-size.util";
import { EMAIL_TEMPLATE_PATHS } from "./email-template.paths";
import type {
  EmailTemplate,
  EmailTemplateFileChanges,
  EmailTemplateListFilters,
  EmailTemplateListResponse,
  EmailTemplatePagination,
  EmailTemplatePayload,
  EmailTemplateUpdatePayload,
} from "../types/email-template.types";

function normalizeEmailTemplate(raw: EmailTemplate): EmailTemplate {
  return {
    ...raw,
    template_name: raw.template_name ?? "",
    module_name: raw.module_name ?? "",
    subject: raw.subject ?? "",
    body: raw.body ?? "",
    variables: Array.isArray(raw.variables) ? raw.variables : [],
    attachments: Array.isArray(raw.attachments) ? raw.attachments : [],
    usage_count: Number(raw.usage_count) || 0,
    is_active: raw.is_active !== false,
    is_default: Boolean(raw.is_default),
  };
}

/** multipart/form-data with the fields as `JSONString` and files under `attachments`. */
export function toEmailTemplateFormData(
  payload: EmailTemplateUpdatePayload,
  files?: EmailTemplateFileChanges,
): FormData {
  const fd = new FormData();
  fd.append("JSONString", JSON.stringify(payload));
  for (const file of files?.attachments ?? []) fd.append("attachments", file, file.name);
  for (const id of files?.deleted_attachment_ids ?? []) fd.append("deleted_attachment_ids", String(id));
  return fd;
}

export async function fetchEmailTemplatesPage(
  page = 1,
  pageSize: number = DEFAULT_LIST_PAGE_SIZE,
  filters?: EmailTemplateListFilters,
): Promise<{ items: EmailTemplate[]; pagination: EmailTemplatePagination }> {
  const params: Record<string, string | number | boolean> = { page, page_size: pageSize };
  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (filters?.module_name) params.module_name = filters.module_name;
  if (typeof filters?.is_active === "boolean") params.is_active = String(filters.is_active);
  if (typeof filters?.is_default === "boolean") params.is_default = String(filters.is_default);
  applyDropdownListParam(params, filters?.dropdown);

  const { data } = await api.get<EmailTemplateListResponse>(EMAIL_TEMPLATE_PATHS.list, { params });
  const parsed = parseListApiPage<EmailTemplate, EmailTemplatePagination>(data, pageSize);
  return { items: parsed.items.map(normalizeEmailTemplate), pagination: parsed.pagination };
}

export async function fetchEmailTemplate(id: number | string): Promise<EmailTemplate> {
  const { data } = await api.get<ApiEnvelope<EmailTemplate>>(EMAIL_TEMPLATE_PATHS.detail(id));
  assertApiSuccess(data);
  return normalizeEmailTemplate(data.data);
}

/** Keeps a single default template per module. */
async function clearOtherDefaults(saved: EmailTemplate): Promise<void> {
  if (!saved.is_default || !saved.module_name) return;
  const { items } = await fetchEmailTemplatesPage(1, 100, { module_name: saved.module_name, is_default: true });
  const others = items.filter((t) => t.id !== saved.id && t.is_default && t.module_name === saved.module_name);
  await Promise.all(
    others.map((t) => api.patch(EMAIL_TEMPLATE_PATHS.detail(t.id), toEmailTemplateFormData({ is_default: false }))),
  );
}

export async function createEmailTemplate(
  payload: EmailTemplatePayload,
  files?: EmailTemplateFileChanges,
): Promise<EmailTemplate> {
  const { data } = await api.post<ApiEnvelope<EmailTemplate>>(
    EMAIL_TEMPLATE_PATHS.list,
    toEmailTemplateFormData(payload, files),
  );
  assertApiSuccess(data);
  const saved = normalizeEmailTemplate(data.data);
  if (payload.is_default) await clearOtherDefaults(saved).catch(() => undefined);
  return saved;
}

export async function updateEmailTemplate(
  id: number | string,
  payload: EmailTemplateUpdatePayload,
  files?: EmailTemplateFileChanges,
): Promise<EmailTemplate> {
  const { data } = await api.patch<ApiEnvelope<EmailTemplate>>(
    EMAIL_TEMPLATE_PATHS.detail(id),
    toEmailTemplateFormData(payload, files),
  );
  assertApiSuccess(data);
  const saved = normalizeEmailTemplate(data.data);
  if (payload.is_default) await clearOtherDefaults(saved).catch(() => undefined);
  return saved;
}

export async function deleteEmailTemplate(id: number | string): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<unknown>>(EMAIL_TEMPLATE_PATHS.detail(id));
  assertApiSuccess(data);
}
