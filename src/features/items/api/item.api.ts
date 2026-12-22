import api from "@/core/api/axios";
import type { EntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { parseEntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { ApiBusinessError } from "@/core/errors/api-business-error";
import { fetchAllEntityIds } from "@/shared/mass-actions";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import {
  applyDropdownListParam,
  resolveDropdownListPages,
  parseListApiPage,
} from "@/shared/utils/list-dropdown-fetch.util";
import type { EntityAttachmentWriteRef } from "@/shared/attachments/entity-attachment.types";
import { updateEntityAttachments } from "@/shared/attachments/update-entity-attachments.util";
import { ITEM_PATHS } from "@/features/items/api/item.paths";
import type {
  Item,
  ItemCreatePayload,
  ItemListResponse,
  ItemUpdatePayload,
  LabourItemWritePayload,
} from "@/features/items/types/item.types";
import type { ItemAttachmentWriteRef } from "@/features/items/utils/item-write-form-data.util";
import { buildItemWriteBody } from "@/features/items/utils/item-write-form-data.util";

function assertEnvelopeSuccess(envelope: { success: boolean; message?: string }) {
  if (!envelope.success) {
    const msg = typeof envelope.message === "string" ? envelope.message : "Request failed";
    throw new ApiBusinessError(msg);
  }
}

export type ItemListFilters = {
  search?: string;
  isActive?: boolean;
  isComposite?: boolean;
  groupId?: number;
  /** Filter items linked to a vendor (`item/?vendor_id=`). */
  vendorId?: number;
  /** Filter by catalog kind (`item/?item_type=`). */
  itemType?: "goods" | "service";
  dropdown?: boolean;
};

export async function fetchItemsPage(
  page = 1,
  pageSize = 20,
  filters?: ItemListFilters,
): Promise<{ items: Item[]; pagination: ItemListResponse["pagination"] }> {
  const params: Record<string, string | number | boolean> = {
    page,
    page_size: pageSize,
  };

  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (filters?.isActive != null) params.is_active = filters.isActive;
  if (filters?.isComposite != null) params.is_composite = filters.isComposite;
  if (filters?.groupId != null) params.group = filters.groupId;
  if (typeof filters?.vendorId === "number" && Number.isFinite(filters.vendorId) && filters.vendorId > 0) {
    params.vendor_id = filters.vendorId;
  }
  if (filters?.itemType === "goods" || filters?.itemType === "service") {
    params.item_type = filters.itemType;
    // Some backends also filter service catalog rows via `service_type`.
    if (filters.itemType === "service") params.service_type = "service";
  }
  applyDropdownListParam(params, filters?.dropdown);

  return resolveDropdownListPages({
    dropdown: filters?.dropdown,
    fetchFirst: async () => {
      const { data } = await api.get<ItemListResponse>(ITEM_PATHS.list, { params });
      return parseListApiPage(data, pageSize);
    },
  });
}

export async function fetchAllItemIds(filters?: ItemListFilters): Promise<number[]> {
  return fetchAllEntityIds((page, pageSize) => fetchItemsPage(page, pageSize, filters));
}

export async function fetchItem(id: number): Promise<Item> {
  const { data } = await api.get<ApiEnvelope<Item>>(ITEM_PATHS.detail(id));
  assertApiSuccess(data);
  return data.data;
}

export async function createItem(
  body: ItemCreatePayload | LabourItemWritePayload,
  options?: { attachmentRefs?: ItemAttachmentWriteRef[] },
): Promise<Item> {
  const payload = buildItemWriteBody(body, options?.attachmentRefs);
  const { data } = await api.post<ApiEnvelope<Item>>(ITEM_PATHS.list, payload);
  assertApiSuccess(data);
  return data.data;
}

export async function updateItem(
  id: number,
  body: ItemUpdatePayload,
  options?: { attachmentRefs?: ItemAttachmentWriteRef[] },
): Promise<Item> {
  const payload = buildItemWriteBody(body, options?.attachmentRefs);
  const { data } = await api.patch<ApiEnvelope<Item>>(ITEM_PATHS.detail(id), payload);
  assertApiSuccess(data);
  return data.data;
}

import type { ItemFolder } from "@/features/items/types/item-folder.types";

export async function fetchItemFolders(id: number): Promise<EntityAttachmentsLibrary> {
  try {
    const { data } = await api.get(ITEM_PATHS.folders(id));
    return parseEntityAttachmentsLibrary(data);
  } catch {
    return { folders: [], files: [], rootFiles: [] } satisfies EntityAttachmentsLibrary;
  }
}

export async function createItemFolder(entityId: number, name: string): Promise<ItemFolder> {
  const { data } = await api.post<ApiEnvelope<ItemFolder> | ItemFolder>(ITEM_PATHS.folders(entityId), { name });
  if (data && typeof data === "object" && "data" in data && data.data) return data.data;
  return data as ItemFolder;
}

export async function updateItemFolder(entityId: number, folderId: number, name: string): Promise<ItemFolder> {
  const { data } = await api.patch<ApiEnvelope<ItemFolder> | ItemFolder>(ITEM_PATHS.folderDetail(entityId, folderId), { name });
  if (data && typeof data === "object" && "data" in data && data.data) return data.data;
  return data as ItemFolder;
}

export async function deleteItemFolder(entityId: number, folderId: number): Promise<void> {
  await api.delete(ITEM_PATHS.folderDetail(entityId, folderId));
}

export async function updateItemAttachments(
  id: number,
  refs: EntityAttachmentWriteRef[],
  options?: { folderId?: number | null },
): Promise<Item> {
  return updateEntityAttachments<Item>(ITEM_PATHS.detail(id), refs, options);
}

export async function deleteItem(id: number): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<unknown>>(ITEM_PATHS.detail(id));
  assertApiSuccess(data);
}

