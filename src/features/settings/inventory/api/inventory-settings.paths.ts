export const INVENTORY_SETTINGS_PATHS = {
  settings: "inventorysettings/",
  settingsDetail: (id: number | string) => `inventorysettings/${id}/`,
  labourRates: "labour-rates/",
  labourRate: (id: number | string) => `labour-rates/${id}/`,
} as const;
