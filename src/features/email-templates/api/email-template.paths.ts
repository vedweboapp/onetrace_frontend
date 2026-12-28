export const EMAIL_TEMPLATE_PATHS = {
  list: "email-templates/",
  detail: (id: number | string) => `email-templates/${id}/`,
  massDelete: "email-templates/mass-delete/",
  folders: "email-templates/folders/",
  uploadImage: "email-templates/upload-image/",
  moduleVariables: "listmodules/",
} as const;
