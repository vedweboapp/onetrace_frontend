export const PROJECT_PATHS = {
  list: "project/",
  detail: (id: number) => `project/${id}/`,
  /** GET /project/{id}/approved-vendor-quotations/ — vendors with approved quotes for PO */
  approvedVendorQuotations: (id: number | string) => `project/${id}/approved-vendor-quotations/`,
  /** GET /project/{id}/jobs/ */
  jobs: (id: number | string) => `project/${id}/jobs/`,
  /** GET /{projectId}/project-forms/ */
  projectFormsList: (projectId: number | string) => `project-forms/?project_id=${projectId}`,
  /** GET /project-forms/{id}/ */
  projectForms: (id: number | string) => `project-forms/${id}/`,
  /** GET /project-forms/{id}/metadata/ */
  projectFormMetadata: (id: number | string) => `project-forms/${id}/metadata/`,
  /** PUT /project-forms/{id}/update/ */
  projectFormUpdate: (id: number | string) => `project-forms/${id}/update/`,
  /** POST /project-forms/{id}/sections/ */
  projectFormSections: (id: number | string) => `project-forms/${id}/sections/`,
  /** POST | PUT /project-forms/{id}/rules/ */
  projectFormRules: (id: number | string) => `project-forms/${id}/rules/`,
  projectLocation: (id: number | string) => `project/${id}/level/`,
  createJobFromLocation: "jobs/",
  massUpdate: (projectId: number | string) => `project/${projectId}/level/operation/mass_update/`,
  folders: (id: number) => `project/${id}/attachments/`,
  folderDetail: (entityId: number, folderId: number) => `project/${entityId}/attachments/${folderId}/`,
} as const;
