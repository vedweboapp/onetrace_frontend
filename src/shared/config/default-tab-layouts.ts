import type { TabLayoutChoice, TabLayoutsMap } from "@/shared/utils/tab-layout.util";

/**
 * Appearance-setting defaults for detail/form tab order.
 * Used on first login / new users when the profile has no `tab_layouts` yet.
 * Keep in sync with screen `detailTabs` arrays and BE preference seeds.
 *
 * Flow convention across modules:
 * 1) Record / work content tabs
 * 2) Attachments → Notes
 * 3) History (related records, when present)
 * 4) Timeline (audit) last
 */
export const DEFAULT_TAB_LAYOUTS: TabLayoutsMap = {
  clientDetail: {
    order: [
      "details",
      "contacts",
      "sites",
      "projects",
      "attachments",
      "notes",
      "history",
      "timeline",
    ],
    hidden: [],
  },
  contactDetail: {
    order: ["details", "attachments", "notes", "timeline"],
    hidden: [],
  },
  siteDetail: {
    order: ["details", "attachments", "notes", "history", "timeline"],
    hidden: [],
  },
  vendorDetail: {
    order: [
      "details",
      "contacts",
      "items",
      "attachments",
      "notes",
      "history",
      "timeline",
    ],
    hidden: [],
  },
  projectDetail: {
    order: [
      "details",
      "drawings",
      "forms",
      "quotations",
      "location",
      "jobs",
      "attachments",
      "notes",
      "history",
      "timeline",
    ],
    hidden: [],
  },
  jobDetail: {
    order: [
      "overview",
      "scheduling",
      "materials",
      "dispatch",
      "returns",
      "forms",
      "attachments",
      "notes",
      "timeline",
    ],
    hidden: [],
  },
  quotationDetail: {
    order: [
      "details",
      "pricing",
      "vendors",
      "jobs",
      "schedule",
      "forms",
      "attachments",
      "notes",
      "timeline",
    ],
    hidden: [],
  },
  quotationForm: { order: ["project", "pricing"], hidden: [] },
  quotationFormModal: { order: ["project", "pricing"], hidden: [] },
  invoiceDetail: {
    order: ["overview", "lineItems", "attachments", "notes", "timeline"],
    hidden: [],
  },
  purchaseOrderDetail: {
    order: ["overview", "lineItems", "attachments", "notes", "timeline"],
    hidden: [],
  },
  purchaseReceiveDetail: {
    order: ["overview", "lineItems", "attachments", "notes", "timeline"],
    hidden: [],
  },
  materialRequestDetail: {
    order: ["overview", "dispatches", "attachments", "notes", "timeline"],
    hidden: [],
  },
  itemDetail: { order: ["details", "attachments", "notes", "timeline"], hidden: [] },
  compositeItemDetail: {
    order: ["details", "attachments", "notes", "timeline"],
    hidden: [],
  },
  groupDetail: {
    order: ["details", "attachments", "notes", "timeline"],
    hidden: [],
  },
  dispatchDetail: { order: ["details", "attachments", "notes"], hidden: [] },
  returnToStockDetail: { order: ["details", "attachments", "notes"], hidden: [] },
  userDetail: {
    order: ["overview", "scheduling", "attachments", "notes"],
    hidden: [],
  },
  usersSettings: { order: ["users", "groups"], hidden: [] },
  materialsCatalogue: { order: ["items", "composite", "groups"], hidden: [] },
  personalProfile: { order: ["profile", "appearance"], hidden: [] },
  companySettings: { order: ["organization", "currencies", "schedule"], hidden: [] },
  dataAdministration: { order: ["import", "export"], hidden: [] },
  zohoConnection: { order: ["help", "configure", "webhook", "history"], hidden: [] },
  schedulingDayAgenda: { order: ["jobs", "timeoff"], hidden: [] },
  formBuilder: { order: ["form", "rules", "preview"], hidden: [] },
};

export function getDefaultTabLayout(scope: string): TabLayoutChoice | null {
  return DEFAULT_TAB_LAYOUTS[scope] ?? null;
}
