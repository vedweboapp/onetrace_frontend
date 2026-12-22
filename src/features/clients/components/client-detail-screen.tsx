"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchClient } from "@/features/clients/api/client.api";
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
  EntityHistoryCategorySection,
  EntityRelatedListLayout,
  RelatedListTabsHeader,
  useRelatedListDetailTabs,
  type RelatedListNavItem,
} from "@/shared/components/entity";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import type { AppTabItem } from "@/shared/ui";
import type { EntityHistoryCategory } from "@/shared/components/entity/entity-history-types";

const CLIENT_HISTORY: EntityHistoryCategory[] = ["jobs", "quotations", "invoices"];

type Props = {
  clientId: number;
  className?: string;
};

export function ClientDetailScreen({ clientId, className }: Props) {
  const t = useTranslations("Dashboard.clients");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const tabsStorageKey = useTabOrderStorageKey("clientDetail");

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
      { id: "sites", label: t("detail.tabs.sites") },
      { id: "projects", label: t("detail.tabs.projects") },
      { id: "attachments", label: t("detail.tabs.attachments") },
      { id: "notes", label: tCommon("notesTab.title") },
      ...CLIENT_HISTORY.map((c) => ({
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
        <RelatedListTabsHeader
          sections={related}
          tabs={detailTabs}
          value={activeTab}
          onValueChange={changeTab}
          overviewTabId="details"
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.tabsAria")}
          panelIdPrefix="client-detail-tab"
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
          ) : error ? (
            <EntityDetailErrorState
              fill
              message={error}
              retryLabel={t("detail.retry")}
              onRetry={retry}
            />
          ) : loading ? (
            <EntityDetailTabLoadingState />
          ) : detail && activeTab === "details" ? (
            <EntityRelatedListLayout
              scope="client"
              overview={<ClientDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />}
              sections={related.map((s) => ({
                ...s,
                render: () => {
                  switch (s.id) {
                    case "contacts":
                      return <ClientContactsTab clientId={detail.id} />;
                    case "sites":
                      return <ClientSitesTab clientId={detail.id} />;
                    case "projects":
                      return <ClientProjectsTab clientId={detail.id} />;
                    case "attachments":
                      return <ClientAttachmentsTab detail={detail} onSaved={retry} />;
                    case "notes":
                      return <EntityNotesTab detailPath={CLIENT_PATHS.detail(detail.id)} />;
                    default:
                      return s.id.startsWith("history-") ? (
                        <EntityHistoryCategorySection
                          scope={{ kind: "client", id: detail.id }}
                          category={s.id.slice("history-".length) as EntityHistoryCategory}
                        />
                      ) : null;
                  }
                },
              }))}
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
