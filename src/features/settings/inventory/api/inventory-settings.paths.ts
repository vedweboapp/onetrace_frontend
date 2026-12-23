export const INVENTORY_SETTINGS_PATHS = {
  itemManage: "inventorysettings/itemmanage/",
  itemManageById: (id: number | string) => `inventorysettings/itemmanage/${id}/`,
  labourRates: "inventorysettings/labour-rates/",
  labourRate: (id: number | string) => `inventorysettings/labour-rates/${id}/`,
  labelTemplates: "inventorysettings/label-templates/",
  labelTemplate: (id: number | string) => `inventorysettings/label-templates/${id}/`,
} as const;
