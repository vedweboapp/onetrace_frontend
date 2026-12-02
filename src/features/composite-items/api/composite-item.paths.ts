export const COMPOSITE_ITEM_PATHS = {
  list: "composite-item/",
  detail: (id: number) => `composite-item/${id}/`,
  attachmentDetail: (id: number) => `item/${id}/`,
  folders: (id: number) => `item/${id}/attachments/`,
  folderDetail: (entityId: number, folderId: number) => `item/${entityId}/attachments/${folderId}/`,
} as const;
