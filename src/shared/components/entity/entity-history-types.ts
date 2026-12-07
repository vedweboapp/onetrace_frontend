export type EntityHistoryCategory =
  | "jobs"
  | "quotations"
  | "invoices"
  | "purchaseOrders"
  | "purchaseReceives";

export type EntityHistoryScope =
  | { kind: "client"; id: number }
  | { kind: "vendor"; id: number }
  | { kind: "site"; id: number }
  | { kind: "project"; id: number };

export type EntityHistoryStatusOption = {
  value: string;
  label: string;
};
