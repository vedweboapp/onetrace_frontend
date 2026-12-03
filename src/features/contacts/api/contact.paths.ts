export const CONTACT_PATHS = {
  list: "contact/",
  detail: (id: number) => `contact/${id}/`,
  folders: (id: number) => `contact/${id}/attachments/`,
  folderDetail: (entityId: number, folderId: number) => `contact/${entityId}/attachments/${folderId}/`,
} as const;
