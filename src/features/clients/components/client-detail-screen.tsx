"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchClient, updateClientAttachments } from "@/features/clients/api/client.api";
import { CLIENT_PATHS } from "@/features/clients/api/client.paths";
import { ClientContactsTab } from "@/features/clients/components/client-contacts-tab";
import { ClientDetailBody } from "@/features/clients/components/client-detail-body";
import { ClientProjectsTab } from "@/features/clients/components/client-projects-tab";
import { ClientSitesTab } from "@/features/clients/components/client-sites-tab";
import { ClientAttachmentsTab } from "./client-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailEditButton,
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
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { ActiveStatusBadge, CustomizableAppTabs, type AppTabItem } from "@/shared/ui";

type Props = {
  clientId: number;
  className?: string;
};

export function ClientDetailScreen({ clientId, className }: Props) {
  const t = useTranslations("Dashboard.clients");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabsStorageKey = useTabOrderStorageKey("clientDetail");
  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [
      { id: "details", label: t("detail.tabs.details") },
      { id: "contacts", label: t("detail.tabs.contacts") },
      { id: "sites", label: t("detail.tabs.sites") },
      { id: "projects", label: t("detail.tabs.projects") },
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

  return (
    <EntityDetailScreen
      entityId={clientId}
      className={className}
      listSection="clients"
      listRoute={routes.dashboard.clients}
      loadError={t("detailLoadError")}
      fetch={fetchClient}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("clients"), href: routes.dashboard.clients },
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
          panelIdPrefix="client-detail-tab"
          className="-mx-1 px-1 sm:-mx-0 sm:px-0"
        />
      }
      actions={({ listBack }) => (
        <EntityDetailEditButton
          label={t("detail.editWithIcon")}
          listBack={listBack}
          fallbackRoute={routes.dashboard.clients}
        />
      )}


      renderSurface={({ detail, loading, error, retry, dateFmt }) => (
        <div
          role="tabpanel"
          id={`client-detail-tab-${activeTab}`}
          aria-labelledby={`client-detail-tab-trigger-${activeTab}`}
          className={entityDetailTabPanelClassName}
        >
          {loading && activeTab === "details" ? (
            <EntityDetailLoadingSkeleton fill />
          ) : error && activeTab === "details" ? (
            <EntityDetailErrorState
              fill
              message={error}
              retryLabel={t("detail.retry")}
              onRetry={retry}
            />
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
                    { key: "email", label: t("fields.email"), value: detailCardText(detail.email) },
                    { key: "phone", label: t("fields.phone"), value: detailCardText(detail.phone) },
                    {
                      key: "status",
                      label: t("table.status"),
                      value: detail.is_active ? t("status.active") : t("status.inactive"),
                    },
                    {
                      key: "id",
                      label: "ID",
                      value: `#${detail.id}`,
                    },
                  ]}
                />
              </div>

              <ClientDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />
            </div>
          ) : loading ? (
            <EntityDetailTabLoadingState />
          ) : error ? (
            <EntityDetailErrorState
              fill
              message={error}
              retryLabel={t("detail.retry")}
              onRetry={retry}
            />
          ) : detail && activeTab === "contacts" ? (
            <ClientContactsTab clientId={detail.id} />
          ) : detail && activeTab === "sites" ? (
            <ClientSitesTab clientId={detail.id} />
          ) : detail && activeTab === "projects" ? (
            <ClientProjectsTab clientId={detail.id} />
          ) : detail && activeTab === "attachments" ? (
            <ClientAttachmentsTab detail={detail} onSaved={retry} />
          ) : detail && activeTab === "notes" ? (
            <EntityNotesTab detailPath={CLIENT_PATHS.detail(detail.id)} />
          ) : detail && activeTab === "history" ? (
            <EntityHistoryTab
              scope={{ kind: "client", id: detail.id }}
              categories={["jobs", "quotations", "invoices"]}
            />
          ) : detail && activeTab === "timeline" ? (
            <EntityAuditTimeline
              module={AUDIT_TRAIL_MODULES.client}
              objectId={detail.id}
              dateFmt={dateFmt}
            />
          ) : null}
        </div>
      )}
    />
  );
}


