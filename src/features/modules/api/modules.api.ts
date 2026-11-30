import api from "@/core/api/axios";
import { MODULES_API_PATHS } from "./modules.paths";

export async function getModulesList(params?: any): Promise<any> {
  const { data } = await api.get(MODULES_API_PATHS.modulesList, { params });
  return data;
}

export type ModuleNameItem = {
  value: string;
  label: string;
};

/** GET modules/names/ — returns the list of available modules with value + label. */
export async function fetchModuleNames(): Promise<ModuleNameItem[]> {
  const { data } = await api.get<
    ModuleNameItem[] | { results?: ModuleNameItem[]; data?: ModuleNameItem[] }
  >(MODULES_API_PATHS.modulesNames);
  if (Array.isArray(data)) return data;
  if (data && "data" in data && Array.isArray(data.data)) return data.data;
  if (data && "results" in data && Array.isArray(data.results)) return data.results;
  return [];
}

export type ModuleFolderTemplateItem = {
  id: number;
  name?: string;
  folder_name?: string;
  module?: number | { id: number; name: string };
  module_id?: number;
  module_name?: string;
  sort_order?: number;
  is_active?: boolean;
  default_files?: ModuleFolderDefaultFileItem[];
  [key: string]: unknown;
};

/** GET module-folder-templates/{id}/ — returns a single folder template by id. */
export async function fetchModuleFolderTemplateDetail(
  templateId: number | string,
): Promise<ModuleFolderTemplateItem | null> {
  const { data } = await api.get<
    ModuleFolderTemplateItem | { data?: ModuleFolderTemplateItem }
  >(MODULES_API_PATHS.moduleFolderTemplateDetail(templateId));
  if (data && typeof data === "object" && "data" in data && data.data) {
    return data.data as ModuleFolderTemplateItem;
  }
  return (data as ModuleFolderTemplateItem) ?? null;
}

/** GET module-folder-templates/ — returns module-wise folder templates, optionally filtered by module_name. */
export async function fetchModuleFolderTemplates(
  moduleName?: string,
): Promise<ModuleFolderTemplateItem[]> {
  const { data } = await api.get<
    ModuleFolderTemplateItem[] | { results?: ModuleFolderTemplateItem[]; data?: ModuleFolderTemplateItem[] }
  >(MODULES_API_PATHS.moduleFolderTemplates, {
    params: moduleName ? { module_name: moduleName } : undefined,
  });
  if (Array.isArray(data)) return data;
  if (data && "results" in data && Array.isArray(data.results)) return data.results;
  if (data && "data" in data && Array.isArray(data.data)) return data.data;
  return [];
}

export type ModuleFolderDefaultFileItem = {
  id: number;
  name?: string;
  file_name?: string;
  file?: string;
  file_url?: string;
  url?: string;
  size?: number;
  file_size?: number;
  content_type_value?: string;
  created_at?: string;
  [key: string]: unknown;
};

/** POST module-folder-templates/{id}/default-files/ — uploads a default file into a folder template. */
export async function uploadModuleFolderDefaultFile(
  templateId: number | string,
  file: globalThis.File,
): Promise<ModuleFolderDefaultFileItem> {
  const formData = new FormData();
  formData.append("files", file);
  const { data } = await api.post<
    ModuleFolderDefaultFileItem | { data?: ModuleFolderDefaultFileItem }
  >(
    MODULES_API_PATHS.moduleFolderTemplateDefaultFiles(templateId),
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  if (data && typeof data === "object" && "data" in data && data.data) {
    return data.data as ModuleFolderDefaultFileItem;
  }
  return data as ModuleFolderDefaultFileItem;
}
/** DELETE module-folder-templates/{id}/default-files/{fileId}/ — deletes a default file. */
export async function deleteModuleFolderDefaultFile(
  templateId: number | string,
  fileId: number | string,
): Promise<void> {
  await api.delete(
    MODULES_API_PATHS.moduleFolderTemplateDefaultFileDelete(templateId, fileId),
  );
}

export async function fetchModuleFolderDefaultFiles(
  templateId: number | string,
): Promise<ModuleFolderDefaultFileItem[]> {
  const { data } = await api.get<
    | ModuleFolderDefaultFileItem[]
    | { results?: ModuleFolderDefaultFileItem[]; data?: ModuleFolderDefaultFileItem[] }
  >(MODULES_API_PATHS.moduleFolderTemplateDefaultFiles(templateId));
  if (Array.isArray(data)) return data;
  if (data && "results" in data && Array.isArray(data.results)) return data.results;
  if (data && "data" in data && Array.isArray(data.data)) return data.data;
  return [];
}

/** POST module-folder-templates/ — creates a new folder template for a module. */
export async function createModuleFolderTemplate(payload: {
  module: string;
  name: string;
  sort_order: number;
  is_active: boolean;
}): Promise<ModuleFolderTemplateItem> {
  const { data } = await api.post<
    ModuleFolderTemplateItem | { data?: ModuleFolderTemplateItem }
  >(MODULES_API_PATHS.moduleFolderTemplates, payload);
  if (data && typeof data === "object" && "data" in data && data.data) {
    return data.data as ModuleFolderTemplateItem;
  }
  return data as ModuleFolderTemplateItem;
}

/** PATCH module-folder-templates/{id}/ — renames (or partially updates) a folder template. */
export async function updateModuleFolderTemplate(
  templateId: number | string,
  payload: Partial<{ name: string; sort_order: number; is_active: boolean }>,
): Promise<ModuleFolderTemplateItem> {
  const { data } = await api.patch<
    ModuleFolderTemplateItem | { data?: ModuleFolderTemplateItem }
  >(MODULES_API_PATHS.moduleFolderTemplateDetail(templateId), payload);
  if (data && typeof data === "object" && "data" in data && data.data) {
    return data.data as ModuleFolderTemplateItem;
  }
  return data as ModuleFolderTemplateItem;
}

/** DELETE module-folder-templates/{id}/ — deletes a folder template. */
export async function deleteModuleFolderTemplate(
  templateId: number | string,
): Promise<void> {
  await api.delete(MODULES_API_PATHS.moduleFolderTemplateDetail(templateId));
}
