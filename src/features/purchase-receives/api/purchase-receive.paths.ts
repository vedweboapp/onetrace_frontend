export const PURCHASE_RECEIVE_PATHS = {
  list: "purchasereceives/",
  detail: (id: number) => `purchasereceives/${id}/`,
  folders: (id: number) => `purchasereceives/${id}/attachments/`,
  folderDetail: (prId: number, folderId: number) => `purchasereceives/${prId}/attachments/${folderId}/`,
} as const;
