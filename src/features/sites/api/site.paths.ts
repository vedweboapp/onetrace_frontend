export const SITE_PATHS = {
  list: "site/",
  detail: (id: number) => `site/${id}/`,
  folders: (id: number) => `site/${id}/attachments/`,
  folderDetail: (entityId: number, folderId: number) => `site/${entityId}/attachments/${folderId}/`,
} as const;
