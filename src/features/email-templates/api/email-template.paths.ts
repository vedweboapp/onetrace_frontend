export const EMAIL_TEMPLATE_PATHS = {
  list: "settings/email-templates/",
  detail: (id: number | string) => `settings/email-templates/${id}/`,
  moduleVariables: "listmodules/",
} as const;
