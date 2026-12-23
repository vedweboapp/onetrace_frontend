export const TAX_PATHS = {
  list: "tax-codes/",
  detail: (id: number | string) => `tax-codes/${id}/`,
} as const;

