"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { EntityContactsTab } from "@/features/contacts/components/entity-contacts-tab";
import { deleteVendor, fetchVendor, updateVendorAttachments } from "@/features/vendors/api/vendor.api";
import { VENDOR_PATHS } from "@/features/vendors/api/vendor.paths";
import { VendorDetailBody } from "@/features/vendors/components/vendor-detail-body";
import { VendorItemsTab } from "@/features/vendors/components/vendor-items-tab";
import type { Vendor } from "@/features/vendors/types/vendor.types";
import { VendorAttachmentsTab } from "./vendor-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailDeleteEditActions,
  EntityDetailErrorState,
  EntityDetailLoadingSkeleton,
  EntityDetailScreen,
  EntityDetailTabLoadingState,
  EntityHistoryCategorySection,
  EntityRelatedListLayout,
  RelatedListTabsHeader,
  useRelatedListDetailTabs,
  type RelatedListNavItem,
} from "@/shared/components/entity";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { ConfirmDialog, type AppTabItem } from "@/shared/ui";
import type { EntityHistoryCategory } from "@/shared/components/entity/entity-history-types";

const VENDOR_HISTORY: EntityHistoryCategory[] = ["quotations", "purchaseOrders", "purchaseReceives"];

type Props = {
  vendorId: number;
};

export function VendorDetailScreen({ vendorId }: Props) {
  const t = useTranslations("Dashboard.vendors");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const tabsStorageKey = useTabOrderStorageKey("vendorDetail");
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [detailForDelete, setDetailForDelete] = React.useState<Vendor | null>(null);

  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [
      { id: "details", label: tCommon("relatedList.overview") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [tAudit, tCommon],
  );

  const related = React.useMemo<RelatedListNavItem[]>(
    () => [
      { id: "contacts", label: t("detail.tabs.contacts") },
      { id: "items", label: t("detail.tabs.items") },
      { id: "attachments", label: t("detail.tabs.attachments") },
      { id: "notes", label: tCommon("notesTab.title") },
      ...VENDOR_HISTORY.map((c) => ({
        id: `history-${c}`,
        label: tCommon(`historyTab.categories.${c}`),
        defaultOpen: false,
      })),
    ],
    [t, tCommon],
  );

  const { activeTab, changeTab } = useRelatedListDetailTabs({
    tabIds: detailTabs.map((x) => x.id),
    relatedIds: related.map((x) => x.id),
    defaultTab: "details",
  });

  async function confirmDelete() {
    if (!detailForDelete) return;
    setDeleting(true);
    try {
      await deleteVendor(detailForDelete.id);
      toastSuccess(t("deletedToast"));
      router.push(routes.dashboard.vendors);
    } catch (error) {
      toastApiError(error, t("loadError"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <EntityDetailScreen
      entityId={vendorId}
      listSection="vendors"
      listRoute={routes.dashboard.vendors}
      loadError={t("detailLoadError")}
      fetch={fetchVendor}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("vendors"), href: routes.dashboard.vendors },
            { label: detail.name },
          ]}
        />
      )}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      headerExtension={
        <RelatedListTabsHeader
          sections={related}
          tabs={detailTabs}
          value={activeTab}
          onValueChange={changeTab}
          overviewTabId="details"
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.tabsAria")}
          panelIdPrefix="vendor-detail-tab"
        />
      }
      actions={({ detail, listBack }) => (
        <EntityDetailDeleteEditActions
          deleteLabel={t("delete")}
          onDelete={() => {
            setDetailForDelete(detail);
            setDeleteOpen(true);
          }}
          label={t("edit")}
          listBack={listBack}
          fallbackRoute={routes.dashboard.vendors}
        />
      )}
      footer={
        <ConfirmDialog
          open={deleteOpen}
          onClose={() => (!deleting ? setDeleteOpen(false) : undefined)}
          onConfirm={() => void confirmDelete()}
          title={t("deleteConfirmTitle")}
          body={t("deleteConfirmBody")}
          highlight={detailForDelete?.name}
          confirmLabel={t("confirmDelete")}
          cancelLabel={t("modal.cancel")}
          isBusy={deleting}
        />
      }
      renderSurface={({ detail, loading, error, retry, dateFmt }) => (
        <div
          role="tabpanel"
          id={`vendor-detail-tab-${activeTab}`}
          aria-labelledby={`vendor-detail-tab-trigger-${activeTab}`}
          className={entityDetailTabPanelClassName}
        >
          {loading && activeTab === "details" ? (
            <EntityDetailLoadingSkeleton fill />
          ) : error ? (
            <EntityDetailErrorState fill message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : loading ? (
            <EntityDetailTabLoadingState />
          ) : detail && activeTab === "details" ? (
            <EntityRelatedListLayout
              scope="vendor"
              overview={<VendorDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />}
              sections={related.map((s) => ({
                ...s,
                render: () => {
                  switch (s.id) {
                    case "contacts":
                      return <EntityContactsTab entityType="vendor" entityId={detail.id} />;
                    case "items":
                      return <VendorItemsTab vendorId={detail.id} />;
                    case "attachments":
                      return <VendorAttachmentsTab detail={detail} onSaved={retry} />;
                    case "notes":
                      return <EntityNotesTab detailPath={VENDOR_PATHS.detail(detail.id)} />;
                    case "history-quotations":
                    case "history-purchaseOrders":
                    case "history-purchaseReceives":
                      return (
                        <EntityHistoryCategorySection
                          scope={{ kind: "vendor", id: detail.id }}
                          category={s.id.slice("history-".length) as EntityHistoryCategory}
                        />
                      );
                    default:
                      return null;
                  }
                },
              }))}
            />
          ) : detail && activeTab === "timeline" ? (
            <EntityAuditTimeline
              module={AUDIT_TRAIL_MODULES.vendor}
              objectId={detail.id}
              dateFmt={dateFmt}
            />
          ) : null}
        </div>
      )}
    />
  );
}