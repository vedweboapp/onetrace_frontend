import api from "@/core/api/axios";
import { assertApiSuccess, type ApiEnvelope } from "@/core/types/api.types";
import type { EntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { parseEntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { QUOTATION_PATHS } from "./quotation.paths";
import type { QuotationFolder } from "../types/quotation-folder.types";

export async function fetchQuotationFolders(quotationId: number): Promise<EntityAttachmentsLibrary> {
  try {
    const { data } = await api.get(QUOTATION_PATHS.folders(quotationId));
    return parseEntityAttachmentsLibrary(data);
  } catch {
    return { folders: [], files: [], rootFiles: [] } satisfies EntityAttachmentsLibrary;
  }
}

export async function createQuotationFolder(
  quotationId: number,
  name: string,
): Promise<QuotationFolder> {
  const { data } = await api.post(QUOTATION_PATHS.folders(quotationId), {
    name: name.trim(),
  });
  if (data && typeof data === "object" && "success" in data) {
    assertApiSuccess(data as ApiEnvelope<QuotationFolder>);
    return (data as ApiEnvelope<QuotationFolder>).data;
  }
  return data as QuotationFolder;
}

export async function updateQuotationFolder(
  quotationId: number,
  folderId: number,
  name: string,
): Promise<QuotationFolder> {
  const { data } = await api.patch(QUOTATION_PATHS.folderDetail(quotationId, folderId), {
    name: name.trim(),
  });
  if (data && typeof data === "object" && "success" in data) {
    assertApiSuccess(data as ApiEnvelope<QuotationFolder>);
    return (data as ApiEnvelope<QuotationFolder>).data;
  }
  return data as QuotationFolder;
}

export async function deleteQuotationFolder(
  quotationId: number,
  folderId: number,
): Promise<void> {
  await api.delete(QUOTATION_PATHS.folderDetail(quotationId, folderId));
}
