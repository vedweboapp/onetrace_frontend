export const MODULES_API_PATHS = {
  modulesList: "modules/",
  modulesNames: "modules/names/",
  moduleFolderTemplates: "module-folder-templates/",
  moduleFolderTemplateDetail: (id: number | string) =>
    `module-folder-templates/${id}/`,
  moduleFolderTemplateDefaultFiles: (id: number | string) =>
    `module-folder-templates/${id}/default-files/`,
  moduleFolderTemplateDefaultFileDelete: (
    templateId: number | string,
    fileId: number | string,
  ) => `module-folder-templates/${templateId}/default-files/${fileId}/`,
};
