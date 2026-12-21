"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchPurchaseReceive, updatePurchaseReceiveAttachments } from "@/features/purchase-receives/api/purchase-receive.api";
import { PURCHASE_RECEIVE_PATHS } from "@/features/purchase-receives/api/purchase-receive.paths";
import { PurchaseReceiveDetailBody } from "@/features/purchase-receives/components/purchase-receive-detail-body";
import type { PurchaseReceiveDetail } from "@/features/purchase-receives/types/purchase-receive.types";
import {
  nestedId,
  normalizePurchaseReceiveStatus,
  purchaseReceivePoLabel,
  purchaseReceiveVendorLabel,
} from "@/features/purchase-receives/utils/purchase-receive-nested-fields.util";
import { fetchVendorsPage } from "@/features/vendors/api/vendor.api";
import { PurchaseReceiveAttachmentsTab } from "@/features/purchase-receives/components/purchase-receive-attachments-tab";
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
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";

type Props = {
  purchaseReceiveId: number;
};

export function PurchaseReceiveDetailScreen({ purchaseReceiveId }: Props) {
  const t = useTranslations("Dashboard.purchaseReceives");
  const tNav = useTranslations("Dashboard.sidebar");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const tCommon = useTranslations("Dashboard.common");
  const tabsStorageKey = useTabOrderStorageKey("purchaseReceiveDetail");
  const dateFmt = React.useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  const [vendorNames, setVendorNames] = React.useState<Record<number, string>>({});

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

  const statusLabel = React.useCallback(
    (code: string | null | undefined) => {
      const norm = normalizePurchaseReceiveStatus(code);
      if (norm === "draft") return t("status.draft");
      if (norm === "partial") return t("status.partial");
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
    <EntityDetailScreen<PurchaseReceiveDetail>
      entityId={purchaseReceiveId}
      listSection="purchase-receives"
      listRoute={routes.dashboard.purchaseReceives}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      loadError={t("detailLoadError")}
      fetch={fetchPurchaseReceive}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("purchaseReceives"), href: routes.dashboard.purchaseReceives },
            { label: detail.purchase_receive_number },
          ]}
        />
      )}
      showSummary={activeTab === "overview"}
      summary={(detail) => {
        const vendorId = nestedId(detail.vendor);
        return (
          <DetailBusinessCard
            avatar={
              <DetailBusinessCardAvatar label={detail.purchase_receive_number || "Receive"} />
            }
            title={detail.purchase_receive_number}
            fields={[
              {
                key: "number",
                label: t("fields.purchaseReceiveNumber"),
                value: detailCardText(detail.purchase_receive_number),
              },
              {
                key: "vendor",
                label: t("fields.vendor"),
                value: purchaseReceiveVendorLabel(
                  detail.vendor,
                  vendorId != null ? vendorNames[vendorId] : undefined,
                ),
              },
              {
                key: "po",
                label: t("fields.purchaseOrder"),
                value: purchaseReceivePoLabel(detail),
              },
              {
                key: "receiveDate",
                label: t("fields.receiveDate"),
                value: formatFlexibleApiDate(detail.receive_date, dateFmt) || "—",
              },
              {
                key: "status",
                label: t("fields.status"),
                value: statusLabel(detail.status),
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
          panelIdPrefix="purchase-receive-detail-tab"
        />
      }
      actions={({ listBack }) => (
        <EntityDetailEditButton
          listBack={listBack}
          fallbackRoute={routes.dashboard.purchaseReceives}
          label={t("edit")}
        />
      )}
      renderSurface={({ detail, dateFmt, retry }) => {
        if (!detail) return null;
        if (activeTab === "timeline") {
          return (
            <div
              role="tabpanel"
              id={`purchase-receive-detail-tab-${activeTab}`}
              aria-labelledby={`purchase-receive-detail-tab-trigger-${activeTab}`}
              className={entityDetailTabPanelClassName}
            >
              <EntityAuditTimeline
                module={AUDIT_TRAIL_MODULES.purchaseReceive}
                objectId={detail.id}
                dateFmt={dateFmt}
              />
            </div>
          );
        }
        const body = (bodyTab: "overview" | "lineItems") => (
          <PurchaseReceiveDetailBody
            detail={detail}
            activeTab={bodyTab}
            statusLabel={statusLabel}
            vendorNames={vendorNames}
            dateFmt={dateFmt}
          />
        );
        return (
          <div
            role="tabpanel"
            id={`purchase-receive-detail-tab-${activeTab}`}
            aria-labelledby={`purchase-receive-detail-tab-trigger-${activeTab}`}
            className={entityDetailTabPanelClassName}
          >
            <EntityRelatedListLayout
              scope="purchaseReceive"
              overview={body("overview")}
              sections={related.map((s) => ({
                ...s,
                render: () =>
                  s.id === "lineItems" ? (
                    body("lineItems")
                  ) : s.id === "attachments" ? (
                    <PurchaseReceiveAttachmentsTab detail={detail} onSaved={retry} />
                  ) : (
                    <EntityNotesTab detailPath={PURCHASE_RECEIVE_PATHS.detail(detail.id)} />
                  ),
              }))}
            />
          </div>
        );
      }}
    />
  );
}
