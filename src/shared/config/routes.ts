export const routes = {
  home: "/",
  auth: {
    login: "/login",
    signUp: "/sign-up",
    forgotPassword: "/forgot-password",
  },
  public: {
    quotation: "/public/client-quotation",
    vendorQuotation: "/public/vendor-quotation",
    vendorQuotationToken: (token: string) => `/public/vendor-quotation/${token}`,
    qrCode: (orgId: string, qrUuid: string) => `/${orgId}/${qrUuid}`,
  },
  dashboard: {
    root: "/home",
    clients: "/clients",
    vendors: "/vendors",
    contacts: "/contacts",
    contactClient: "/contacts?contact_type=client",
    contactVendor: "/contacts?contact_type=vendor",
    sites: "/sites",
    quotations: "/quotations",
    quotationService: "/quotations?quote_category=servicequote",
    quotationProject: "/quotations?quote_category=projectquote",
    invoices: "/invoices",
    purchaseOrders: "/purchase-orders",
    purchaseReceives: "/purchase-receives",
    jobs: "/jobs",
    jobFormFill: (jobId: number | string, formId: number | string, job_form_id: number | string) =>
      `/jobs/${jobId}/form?formId=${formId}&job_form_id=${job_form_id}`,
    jobPinDetail: (jobId: number | string, pinId: number | string, drawingId?: number | string) => {
      const base = `/jobs/${jobId}/pins/${pinId}`;
      return drawingId != null && String(drawingId).trim() !== ""
        ? `${base}?drawingId=${drawingId}`
        : base;
    },
    scheduling: "/scheduling",
    qrCodes: "/qr-codes",
    projects: "/projects",
    projectPinDetail: (projectId: number | string, pinId: number | string, drawingId?: number | string) => {
      const base = `/projects/${projectId}/pins/${pinId}`;
      return drawingId != null && String(drawingId).trim() !== ""
        ? `${base}?drawingId=${drawingId}`
        : base;
    },
    projectLocationDetail: (projectId: number | string, pinId: number | string, drawingId?: number | string) => {
      const base = `/projects/${projectId}/locations/${pinId}`;
      return drawingId != null && String(drawingId).trim() !== ""
        ? `${base}?drawingId=${drawingId}`
        : base;
    },
    groups: "/groups",
    items: "/items",
    compositeItems: "/composite-items",
    materialRequests: "/material-requests",
    dispatches: "/dispatches",
    returnToStock: "/return-to-stock",
    forms: "/forms",
    kioskForms: "/kiosk-forms",
    settings: "/settings",
    settingsPinStatus: "/settings/pin-status",
    settingsProjectStatus: "/settings/project-status",
    settingsJobStatus: "/settings/job-status",
    settingsMaterialStatus: "/settings/material-status",
    settingsTags: "/settings/tag",
    settingsPaymentModes: "/settings/payment-mode",
    settingsPaymentTerms: "/settings/payment-term",
    settingsProjectTypes: "/settings/project-type",
    settingsInstallationTypes: "/settings/installation-type",
    settingsVendorTypes: "/settings/vendor-type",
    settingsUnitTypes: "/settings/unit-type",
    settingsRejectionReasons: "/settings/rejection-reason",
    settingsChecklistTypes: "/settings/checklist-type",
    settingsTaxes: "/settings/taxes",
    settingsCustomization: "/settings/customization",
    settingsUsers: "/settings/users",
    settingsUserGroups: "/settings/user-groups",
    settingsRoles: "/settings/roles",
    settingsProfiles: "/settings/profiles",
    settingsPersonalProfile: "/settings/personal-profile",
    settingsCompanySettings: "/settings/company-settings",
    settingsInventory: "/settings/inventory",
    documentation: "/documentation",
    settingsModules: "/settings/modules",
    settingsProjectForms: "/settings/project-type-forms",
    settingsIntegrations: "/settings/integrations",
    settingsDataAdministration: "/settings/data-administration",
    settingsAuditLogs: "/settings/audit-logs",
    settingsZohoCallback: "/settings/integrations/zoho/callback",
    settingsZohoKeyMapping: "/settings/integrations/zoho/key-mapping",
    settingsZohoConnection: "/settings/integrations/zoho/connection",
    settingsZohoWebhookSetup: "/settings/integrations/zoho/webhook-setup",
    projectJobsForms: "/projects/[id]/job-forms",
    settingsTitle: "/settings/title-settings",
    settingsKiosks: "/settings/kiosks",
    settingsKiosk: "/settings/kiosks",
    settingsKioskMachines: "/settings/kiosk-machine",
    settingsTemplates: "/settings/templates",
    settingsEmailTemplates: "/settings/email-templates",
    settingsEmailTemplatesCreate: "/settings/email-templates/create",
    settingsEmailTemplateDetail: (id: number | string) => `/settings/email-templates/${id}`,
    settingsEmailTemplateEdit: (id: number | string) => `/settings/email-templates/${id}/edit`,
    settingsRules: "/settings/rules",
    settingsRulesDetail: (projectFormId: number | string) => `/settings/rules/${projectFormId}`,
    settingsRulesCreate: (projectFormId?: number | string) =>
      projectFormId ? `/settings/rules/create?project_form=${projectFormId}` : "/settings/rules/create",
    settingsModuleFolderTemplates: "/settings/module-folder-templates",
    settingsModuleFolderTemplatesCreate: (moduleId: number | string) =>
      `/settings/module-folder-templates/create?module=${moduleId}`,
  },
} as const;
