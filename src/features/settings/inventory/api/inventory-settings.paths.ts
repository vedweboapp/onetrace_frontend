export const INVENTORY_SETTINGS_PATHS = {
  itemManage: "inventorysettings/itemmanage/",
  labourRates: "inventorysettings/labour-rates/",
  labourRate: (id: number | string) => `inventorysettings/labour-rates/${id}/`,
} as const;
