export const ITEM_PATHS = {
  list: "item/",
  detail: (id: number) => `item/${id}/`,
  folders: (id: number) => `item/${id}/attachments/`,
  folderDetail: (entityId: number, folderId: number) => `item/${entityId}/attachments/${folderId}/`,
  generateBarcodes: "item/generate-barcodes/",
  barcodeStatus: (taskId: string) => `item/barcode-status/${encodeURIComponent(taskId)}/`,
} as const;

