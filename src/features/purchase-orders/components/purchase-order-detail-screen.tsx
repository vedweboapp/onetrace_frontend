"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchContactsPage } from "@/features/contacts/api/contact.api";
import { formatContactName } from "@/features/contacts/utils/contact-name.util";
import { fetchPurchaseOrder, updatePurchaseOrderAttachments } from "@/features/purchase-orders/api/purchase-order.api";
import { PURCHASE_ORDER_PATHS } from "@/features/purchase-orders/api/purchase-order.paths";
import { PurchaseOrderDetailBody } from "@/features/purchase-orders/components/purchase-order-detail-body";
import type { PurchaseOrderContactRef, PurchaseOrderDetail } from "@/features/purchase-orders/types/purchase-order.types";
import {
  nestedId,
  normalizePurchaseOrderStatus,
  purchaseOrderListAmount,
  purchaseOrderProjectLabel,
  purchaseOrderVendorLabel,
} from "@/features/purchase-orders/utils/purchase-order-nested-fields.util";
import { formatMoneyDisplay } from "@/features/invoices/utils/invoice-money.util";
import { fetchVendorsPage } from "@/features/vendors/api/vendor.api";
import { PurchaseOrderAttachmentsTab } from "./purchase-order-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailEditButton,
  EntityDetailScreen,
  EntityRelatedListLayout,
  RelatedListTabsHeader,
  useRelatedListDetailTabs,
  type RelatedListNavItem,
} from "@/shared/components/entity";
import {
  DetailBusinessCard,
  DetailBusinessCardAvatar,
} from "@/shared/components/layout/detail-business-card";
import { detailCardText } from "@/shared/components/layout/detail-business-card-fields.util";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
type Props = {
  purchaseOrderId: number;
};

export function PurchaseOrderDetailScreen({ purchaseOrderId }: Props) {
  const t = useTranslations("Dashboard.purchaseOrders");
  const tNav = useTranslations("Dashboard.sidebar");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const tCommon = useTranslations("Dashboard.common");
  const tabsStorageKey = useTabOrderStorageKey("purchaseOrderDetail");
  useOrgCurrency();
  const dueFmt = React.useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  const [vendorNames, setVendorNames] = React.useState<Record<number, string>>({});
  const [contactNames, setContactNames] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items: vendors } = await fetchVendorsPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of vendors) mapped[row.id] = row.name;
          setVendorNames(mapped);
        }
      } catch {
        if (!cancelled) setVendorNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items: contacts } = await fetchContactsPage(1, 20, { is_active: true, contact_type: "vendor", dropdown: true });
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of contacts) {
            const label = formatContactName(row);
            if (label) mapped[row.id] = label;
          }
          setContactNames(mapped);
        }
      } catch {
        if (!cancelled) setContactNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const statusLabel = React.useCallback(
    (code: string | null | undefined) => {
      const norm = normalizePurchaseOrderStatus(code);
      if (norm === "draft") return t("status.draft");
      if (norm === "sent") return t("status.sent");
      if (norm === "approved") return t("status.approved");
      if (norm === "received") return t("status.received");
      if (norm === "cancelled") return t("status.cancelled");
      return code?.trim() || "—";
    },
    [t],
  );

  const detailTabs = React.useMemo(
    () => [
      { id: "overview", label: t("tabs.overview") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [t, tAudit],
  );

  const related = React.useMemo<RelatedListNavItem[]>(
    () => [
      { id: "lineItems", label: t("tabs.lineItems") },
      { id: "attachments", label: tCommon("attachmentsTab.title") },
      { id: "notes", label: tCommon("notesTab.title") },
    ],
    [t, tCommon],
  );

  const { activeTab, changeTab } = useRelatedListDetailTabs({
    tabIds: detailTabs.map((x) => x.id),
    relatedIds: related.map((x) => x.id),
    defaultTab: "overview",
  });

  return (
    <EntityDetailScreen<PurchaseOrderDetail>
      entityId={purchaseOrderId}
      listSection="purchase-orders"
      listRoute={routes.dashboard.purchaseOrders}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      loadError={t("detailLoadError")}
      fetch={fetchPurchaseOrder}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("purchaseOrders"), href: routes.dashboard.purchaseOrders },
            { label: detail.purchase_order_number },
          ]}
        />
      )}
      showSummary={activeTab === "overview"}
      summary={(detail) => {
        const vendorId = nestedId(detail.vendor);
        return (
          <DetailBusinessCard
            avatar={
              <DetailBusinessCardAvatar label={detail.purchase_order_number || "PO"} />
            }
            title={detail.purchase_order_number}
            fields={[
              {
                key: "number",
                label: t("fields.purchaseOrderNumber"),
                value: detailCardText(detail.purchase_order_number),
              },
              {
                key: "vendor",
                label: t("fields.vendorName"),
                value: purchaseOrderVendorLabel(
                  detail.vendor,
                  vendorId != null ? vendorNames[vendorId] : undefined,
                ),
              },
              {
                key: "project",
                label: t("fields.projectName"),
                value: purchaseOrderProjectLabel(detail),
              },
              {
                key: "status",
                label: t("fields.status"),
                value: statusLabel(detail.status),
              },
              {
                key: "amount",
                label: t("table.amount"),
                value: formatMoneyDisplay(purchaseOrderListAmount(detail)),
              },
            ]}
          />
        );
      }}
      headerExtension={
        <RelatedListTabsHeader
          sections={related}
          tabs={detailTabs}
          value={activeTab}
          onValueChange={changeTab}
          overviewTabId="overview"
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.backAria")}
          panelIdPrefix="purchase-order-detail-tab"
        />
      }
      actions={({ listBack }) => (
        <EntityDetailEditButton
          listBack={listBack}
          fallbackRoute={routes.dashboard.purchaseOrders}
          label={t("edit")}
        />
      )}
      renderSurface={({ detail, dateFmt, retry }) => {
        if (!detail) return null;
        if (activeTab === "timeline") {
          return (
            <div
              role="tabpanel"
              id={`purchase-order-detail-tab-${activeTab}`}
              aria-labelledby={`purchase-order-detail-tab-trigger-${activeTab}`}
              className={entityDetailTabPanelClassName}
            >
              <EntityAuditTimeline
                module={AUDIT_TRAIL_MODULES.purchaseOrder}
                objectId={detail.id}
                dateFmt={dateFmt}
              />
            </div>
          );
        }
        const vendorId = nestedId(detail.vendor);
        const contactId = nestedId(detail.contact as number | PurchaseOrderContactRef | null | undefined);
        const body = (bodyTab: "overview" | "lineItems") => (
          <PurchaseOrderDetailBody
            detail={detail}
            vendorName={vendorId != null ? vendorNames[vendorId] : undefined}
            contactName={contactId != null ? contactNames[contactId] : undefined}
            dateFmt={dateFmt}
            dueFmt={dueFmt}
            statusLabel={statusLabel(detail.status)}
            activeTab={bodyTab}
            onSaved={retry}
          />
        );
        return (
          <div
            role="tabpanel"
            id={`purchase-order-detail-tab-${activeTab}`}
            aria-labelledby={`purchase-order-detail-tab-trigger-${activeTab}`}
            className={entityDetailTabPanelClassName}
          >
            <EntityRelatedListLayout
              scope="purchaseOrder"
              overview={body("overview")}
              sections={related.map((s) => ({
                ...s,
                render: () =>
                  s.id === "lineItems" ? (
                    body("lineItems")
                  ) : s.id === "attachments" ? (
                    <PurchaseOrderAttachmentsTab detail={detail} onSaved={retry} />
                  ) : (
                    <EntityNotesTab detailPath={PURCHASE_ORDER_PATHS.detail(detail.id)} />
                  ),
              }))}
            />
          </div>
        );
      }}
    />
  );
}