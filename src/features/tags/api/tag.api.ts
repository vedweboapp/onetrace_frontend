import api from "@/core/api/axios";
import { ApiBusinessError } from "@/core/errors/api-business-error";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import {
  applyDropdownListParam,
  resolveDropdownListPages,
  parseListApiPage,
} from "@/shared/utils/list-dropdown-fetch.util";
import { TAG_PATHS } from "./tag.paths";
import type {
  Tag,
  TagCreatePayload,
  TagListResponse,
  TagType,
  TagUpdatePayload,
} from "../types/tag.types";
import { isTagType } from "../utils/tag-type.util";

function assertEnvelopeSuccess(envelope: { success: boolean; message?: string }) {
  if (!envelope.success) {
    const msg = typeof envelope.message === "string" ? envelope.message : "Request failed";
    throw new ApiBusinessError(msg);
  }
}

export type TagListFilters = {
  search?: string;
  is_active?: boolean;
  dropdown?: boolean;
  /** When true, list only customer tags. */
  customer_tags?: boolean;
  /** When true, list only project tags. */
  project_tags?: boolean;
  /** Optional exact type filter if the API supports `type=`. */
  type?: TagType;
};

function toTagWritePayload(body: TagCreatePayload | TagUpdatePayload): Record<string, unknown> {
  const src = body as {
    name?: string;
    type?: string;
    bg_colour?: string;
    text_colour?: string;
    bg_color?: string;
    text_color?: string;
    is_active?: boolean;
  };
  const out: Record<string, unknown> = {};
  if (typeof src.name === "string") out.name = src.name;
  if (isTagType(src.type)) out.type = src.type;
  const bg = src.bg_color ?? src.bg_colour;
  const text = src.text_color ?? src.text_colour;
  if (typeof bg === "string") out.bg_color = bg;
  if (typeof text === "string") out.text_color = text;
  if (typeof src.is_active === "boolean") out.is_active = src.is_active;
  return out;
}

export async function fetchTagsPage(
  page = 1,
  pageSize = 20,
  filters?: TagListFilters,
): Promise<{ items: Tag[]; pagination: TagListResponse["pagination"] }> {
  const params: Record<string, string | number | boolean> = { page, page_size: pageSize };
  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (typeof filters?.is_active === "boolean") params.is_active = String(filters.is_active);
  if (typeof filters?.customer_tags === "boolean") {
    params.customer_tags = String(filters.customer_tags);
  }
  if (typeof filters?.project_tags === "boolean") {
    params.project_tags = String(filters.project_tags);
  }
  if (isTagType(filters?.type)) params.type = filters.type;
  applyDropdownListParam(params, filters?.dropdown);

  return resolveDropdownListPages({
    dropdown: filters?.dropdown,
    fetchFirst: async () => {
      const { data } = await api.get<TagListResponse>(TAG_PATHS.list, { params });
      return parseListApiPage(data, pageSize);
    },
  });
}

export async function fetchTag(id: number): Promise<Tag> {
  const { data } = await api.get<ApiEnvelope<Tag>>(TAG_PATHS.detail(id));
  assertApiSuccess(data);
  return data.data;
}

export async function createTag(body: TagCreatePayload): Promise<Tag> {
  const { data } = await api.post<ApiEnvelope<Tag>>(TAG_PATHS.list, toTagWritePayload(body));
  assertApiSuccess(data);
  return data.data;
}

export async function updateTag(id: number, body: TagUpdatePayload): Promise<Tag> {
  const { data } = await api.patch<ApiEnvelope<Tag>>(TAG_PATHS.detail(id), toTagWritePayload(body));
  assertApiSuccess(data);
  return data.data;
}

export async function deleteTag(id: number): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<unknown>>(TAG_PATHS.detail(id));
  assertEnvelopeSuccess(data);
}
