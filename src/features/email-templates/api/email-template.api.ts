import api from "@/core/api/axios";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import { applyDropdownListParam, parseListApiPage } from "@/shared/utils/list-dropdown-fetch.util";
import { DEFAULT_LIST_PAGE_SIZE } from "@/shared/utils/list-page-size.util";
import { EMAIL_TEMPLATE_PATHS } from "./email-template.paths";
import type {
  EmailTemplate,
  EmailTemplateFileChanges,
  EmailTemplateFolder,
  EmailTemplateImageUpload,
  EmailTemplateListFilters,
  EmailTemplateListResponse,
  EmailTemplatePagination,
  EmailTemplatePayload,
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
  };
}

/** JSON body, or multipart/form-data when files are added or removed. */
export function toEmailTemplateWriteBody(
  payload: EmailTemplatePayload,
  files?: EmailTemplateFileChanges,
): EmailTemplatePayload | FormData {
  const added = files?.attachments ?? [];
  const removed = files?.deleted_attachment_ids ?? [];
  if (added.length === 0 && removed.length === 0) return payload;

  const fd = new FormData();
  for (const [key, value] of Object.entries(payload)) {
    if (value === undefined) continue;
    fd.append(key, Array.isArray(value) ? JSON.stringify(value) : String(value));
  }
  for (const file of added) fd.append("attachments", file, file.name);
  for (const id of removed) fd.append("deleted_attachment_ids", String(id));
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
  if (filters?.folder) params.folder = filters.folder;
  if (typeof filters?.is_active === "boolean") params.is_active = String(filters.is_active);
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

export async function createEmailTemplate(
  payload: EmailTemplatePayload,
  files?: EmailTemplateFileChanges,
): Promise<EmailTemplate> {
  const { data } = await api.post<ApiEnvelope<EmailTemplate>>(
    EMAIL_TEMPLATE_PATHS.list,
    toEmailTemplateWriteBody(payload, files),
  );
  assertApiSuccess(data);
  return normalizeEmailTemplate(data.data);
}

export async function updateEmailTemplate(
  id: number | string,
  payload: EmailTemplatePayload,
  files?: EmailTemplateFileChanges,
): Promise<EmailTemplate> {
  const { data } = await api.patch<ApiEnvelope<EmailTemplate>>(
    EMAIL_TEMPLATE_PATHS.detail(id),
    toEmailTemplateWriteBody(payload, files),
  );
  assertApiSuccess(data);
  return normalizeEmailTemplate(data.data);
}

export async function deleteEmailTemplate(id: number | string): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<unknown>>(EMAIL_TEMPLATE_PATHS.detail(id));
  assertApiSuccess(data);
}

export async function massDeleteEmailTemplates(ids: number[]): Promise<void> {
  const { data } = await api.post<ApiEnvelope<unknown>>(EMAIL_TEMPLATE_PATHS.massDelete, {
    email_template_ids: ids,
  });
  assertApiSuccess(data);
}

export async function fetchEmailTemplateFolders(): Promise<EmailTemplateFolder[]> {
  const { data } = await api.get<ApiEnvelope<EmailTemplateFolder[]>>(EMAIL_TEMPLATE_PATHS.folders);
  assertApiSuccess(data);
  return Array.isArray(data.data) ? data.data : [];
}

export async function uploadEmailTemplateImage(file: File): Promise<EmailTemplateImageUpload> {
  const fd = new FormData();
  fd.append("file", file, file.name);
  const { data } = await api.post<ApiEnvelope<EmailTemplateImageUpload>>(EMAIL_TEMPLATE_PATHS.uploadImage, fd);
  assertApiSuccess(data);
  return data.data;
}
