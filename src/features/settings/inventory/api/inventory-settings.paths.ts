export const INVENTORY_SETTINGS_PATHS = {
  itemManage: "inventorysettings/itemmanage/",
  labourRates: "labour-rates/",
  labourRate: (id: number | string) => `labour-rates/${id}/`,
} as const;
