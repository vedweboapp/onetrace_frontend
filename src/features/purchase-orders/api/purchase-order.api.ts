import api from "@/core/api/axios";
import type { EntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { parseEntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { ApiBusinessError } from "@/core/errors/api-business-error";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import { fetchAllEntityIds } from "@/shared/mass-actions";
import { parseListApiPage } from "@/shared/utils/list-dropdown-fetch.util";
import type { EntityAttachmentWriteRef } from "@/shared/attachments/entity-attachment.types";
import { updateEntityAttachments } from "@/shared/attachments/update-entity-attachments.util";
import { PURCHASE_ORDER_PATHS } from "./purchase-order.paths";
import type {
  PurchaseOrderCreatePayload,
  PurchaseOrderDetail,
  PurchaseOrderListItem,
  PurchaseOrderListResponse,
  PurchaseOrderUpdatePayload,
} from "../types/purchase-order.types";

function assertEnvelopeSuccess(envelope: { success: boolean; message?: string }) {
  if (!envelope.success) {
    const msg = typeof envelope.message === "string" ? envelope.message : "Request failed";
    throw new ApiBusinessError(msg);
  }
}

export type PurchaseOrderListFilters = {
  search?: string;
  status?: string;
  vendor?: number;
  issue_date?: string;
  due_date?: string;
};

export async function fetchPurchaseOrdersPage(
  page = 1,
  pageSize = 20,
  filters?: PurchaseOrderListFilters,
): Promise<{ items: PurchaseOrderListItem[]; pagination: PurchaseOrderListResponse["pagination"] }> {
  const params: Record<string, string | number> = { page, page_size: pageSize };
  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (filters?.status?.trim()) params.status = filters.status.trim();
  if (typeof filters?.vendor === "number" && filters.vendor > 0) params.vendor = filters.vendor;
  if (filters?.issue_date?.trim()) params.issue_date = filters.issue_date.trim();
  if (filters?.due_date?.trim()) params.due_date = filters.due_date.trim();

  const { data } = await api.get<PurchaseOrderListResponse>(
    PURCHASE_ORDER_PATHS.list,
    { params },
  );
  return parseListApiPage(data, pageSize);
}

export async function fetchAllPurchaseOrderIds(filters?: PurchaseOrderListFilters): Promise<number[]> {
  return fetchAllEntityIds((page, pageSize) => fetchPurchaseOrdersPage(page, pageSize, filters));
}

export async function fetchPurchaseOrder(id: number, options?: { silent?: boolean }): Promise<PurchaseOrderDetail> {
  const { data } = await api.get<ApiEnvelope<PurchaseOrderDetail>>(PURCHASE_ORDER_PATHS.detail(id), {
    skipErrorToast: options?.silent === true,
  });
  assertApiSuccess(data);
  return data.data;
}

export async function createPurchaseOrder(body: PurchaseOrderCreatePayload): Promise<PurchaseOrderDetail> {
  const { data } = await api.post<ApiEnvelope<PurchaseOrderDetail>>(
    PURCHASE_ORDER_PATHS.list,
    body,
  );
  assertApiSuccess(data);
  return data.data;
}

export async function updatePurchaseOrder(
  id: number,
  body: PurchaseOrderUpdatePayload,
): Promise<PurchaseOrderDetail> {
  const { data } = await api.patch<ApiEnvelope<PurchaseOrderDetail>>(
    PURCHASE_ORDER_PATHS.detail(id),
    body,
  );
  assertApiSuccess(data);
  return data.data;
}

import type { PurchaseOrderFolder } from "@/features/purchase-orders/types/purchase-order-folder.types";

export async function fetchPurchaseOrderFolders(id: number): Promise<EntityAttachmentsLibrary> {
  try {
    const { data } = await api.get(PURCHASE_ORDER_PATHS.folders(id));
    return parseEntityAttachmentsLibrary(data);
  } catch {
    return { folders: [], files: [], rootFiles: [] } satisfies EntityAttachmentsLibrary;
  }
}

export async function createPurchaseOrderFolder(entityId: number, name: string): Promise<PurchaseOrderFolder> {
  const { data } = await api.post<ApiEnvelope<PurchaseOrderFolder> | PurchaseOrderFolder>(PURCHASE_ORDER_PATHS.folders(entityId), { name });
  if (data && typeof data === "object" && "data" in data && data.data) return data.data;
  return data as PurchaseOrderFolder;
}

export async function updatePurchaseOrderFolder(entityId: number, folderId: number, name: string): Promise<PurchaseOrderFolder> {
  const { data } = await api.patch<ApiEnvelope<PurchaseOrderFolder> | PurchaseOrderFolder>(PURCHASE_ORDER_PATHS.folderDetail(entityId, folderId), { name });
  if (data && typeof data === "object" && "data" in data && data.data) return data.data;
  return data as PurchaseOrderFolder;
}

export async function deletePurchaseOrderFolder(entityId: number, folderId: number): Promise<void> {
  await api.delete(PURCHASE_ORDER_PATHS.folderDetail(entityId, folderId));
}

export async function updatePurchaseOrderAttachments(
  id: number,
  refs: EntityAttachmentWriteRef[],
  options?: { folderId?: number | null },
): Promise<PurchaseOrderDetail> {
  return updateEntityAttachments<PurchaseOrderDetail>(PURCHASE_ORDER_PATHS.detail(id), refs, options);
}

export async function deletePurchaseOrder(id: number): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<null>>(PURCHASE_ORDER_PATHS.detail(id));
  assertApiSuccess(data);
}
