export const GROUP_PATHS = {
  list: "group/",
  detail: (id: number) => `group/${id}/`,
  folders: (id: number) => `group/${id}/attachments/`,
  folderDetail: (entityId: number, folderId: number) => `group/${entityId}/attachments/${folderId}/`,
} as const;
