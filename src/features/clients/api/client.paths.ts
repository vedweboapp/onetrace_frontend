export const CLIENT_PATHS = {
  list: "clients/",
  detail: (id: number) => `clients/${id}/`,
  folders: (id: number) => `clients/${id}/attachments/`,
  folderDetail: (entityId: number, folderId: number) => `clients/${entityId}/attachments/${folderId}/`,
} as const;
