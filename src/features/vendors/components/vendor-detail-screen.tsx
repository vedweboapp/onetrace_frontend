"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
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
  EntityHistoryTab,
} from "@/shared/components/entity";
import {
  DetailBusinessCard,
} from "@/shared/components/layout/detail-business-card";
import { detailCardText } from "@/shared/components/layout/detail-business-card-fields.util";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { ActiveStatusBadge, CustomizableAppTabs, ConfirmDialog, type AppTabItem } from "@/shared/ui";
import { getVendorTypeRows } from "@/features/vendors/utils/vendor-nested-fields.util";

type Props = {
  vendorId: number;
};

export function VendorDetailScreen({ vendorId }: Props) {
  const t = useTranslations("Dashboard.vendors");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabsStorageKey = useTabOrderStorageKey("vendorDetail");
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [detailForDelete, setDetailForDelete] = React.useState<Vendor | null>(null);

  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [
      { id: "details", label: t("detail.tabs.details") },
      { id: "contacts", label: t("detail.tabs.contacts") },
      { id: "items", label: t("detail.tabs.items") },
      { id: "attachments", label: t("detail.tabs.attachments") },
      { id: "notes", label: tCommon("notesTab.title") },
      { id: "history", label: tCommon("historyTab.title") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [t, tAudit, tCommon],
  );

  const allowedDetailTabIds = React.useMemo(() => new Set(detailTabs.map((x) => x.id)), [detailTabs]);

  const tabFromUrl = searchParams.get("tab");
  const [activeTab, setActiveTab] = React.useState(() =>
    tabFromUrl && allowedDetailTabIds.has(tabFromUrl) ? tabFromUrl : "details",
  );

  React.useEffect(() => {
    const tab = searchParams.get("tab");
    if (!tab || !allowedDetailTabIds.has(tab)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab(tab);
    const p = new URLSearchParams(searchParams.toString());
    p.delete("tab");
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [searchParams, pathname, router, allowedDetailTabIds]);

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
        <CustomizableAppTabs
          tabs={detailTabs}
          value={activeTab}
          onValueChange={(tab) => {
            setActiveTab(tab);
            const p = new URLSearchParams(searchParams.toString());
            if (tab === "details") p.delete("tab");
            else p.set("tab", tab);
            const qs = p.toString();
            router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
          }}
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.tabsAria")}
          panelIdPrefix="vendor-detail-tab"
          className="-mx-1 px-1 sm:-mx-0 sm:px-0"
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
          ) : error && activeTab === "details" ? (
            <EntityDetailErrorState fill message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "details" ? (
            <div>
              <div className="px-0 pb-3 pt-1 sm:pb-4">
                <DetailBusinessCard
                  title={detail.name}
                  badge={
                    <ActiveStatusBadge
                      active={detail.is_active}
                      label={detail.is_active ? t("status.active") : t("status.inactive")}
                    />
                  }
                  fields={[
                    { key: "name", label: t("fields.name"), value: detailCardText(detail.name) },
                    {
                      key: "type",
                      label: t("fields.type"),
                      value: detailCardText(
                        getVendorTypeRows(detail)
                          .map((row) => row.name?.trim())
                          .filter(Boolean)
                          .join(", "),
                      ),
                    },
                    { key: "email", label: t("fields.email"), value: detailCardText(detail.email) },
                    { key: "phone", label: t("fields.phone"), value: detailCardText(detail.phone) },
                    {
                      key: "status",
                      label: t("fields.status"),
                      value: detail.is_active ? t("status.active") : t("status.inactive"),
                    },
                  ]}
                />
              </div>

              <VendorDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />
            </div>
          ) : loading ? (
            <EntityDetailTabLoadingState />
          ) : error ? (
            <EntityDetailErrorState fill message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "contacts" ? (
            <EntityContactsTab entityType="vendor" entityId={detail.id} />
          ) : detail && activeTab === "items" ? (
            <VendorItemsTab vendorId={detail.id} />
          ) : detail && activeTab === "attachments" ? (
            <VendorAttachmentsTab detail={detail} onSaved={retry} />
          ) : detail && activeTab === "notes" ? (
            <EntityNotesTab detailPath={VENDOR_PATHS.detail(detail.id)} />
          ) : detail && activeTab === "history" ? (
            <EntityHistoryTab
              scope={{ kind: "vendor", id: detail.id }}
              categories={["purchaseOrders", "purchaseReceives"]}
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