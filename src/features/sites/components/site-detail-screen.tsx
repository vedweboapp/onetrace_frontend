"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchClientsPage } from "@/features/clients/api/client.api";
import { fetchSite, updateSiteAttachments } from "@/features/sites/api/site.api";
import { SITE_PATHS } from "@/features/sites/api/site.paths";
import { SiteDetailBody } from "@/features/sites/components/site-detail-body";
import type { Site } from "@/features/sites/types/site.types";
import { SiteAttachmentsTab } from "./site-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailEditButton,
  EntityDetailErrorState,
  EntityDetailLoadingSkeleton,
  EntityDetailScreen,
  EntityHistoryCategorySection,
  EntityRelatedListLayout,
  RelatedListTabsHeader,
  useRelatedListDetailTabs,
  type RelatedListNavItem,
} from "@/shared/components/entity";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import {
  detailCardRefName,
  detailCardText,
} from "@/shared/components/layout/detail-business-card-fields.util";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import type { AppTabItem } from "@/shared/ui";

function siteClientId(site: Site): number | null {
  if (typeof site.client === "number" && Number.isFinite(site.client) && site.client > 0) return site.client;
  if (site.client && typeof site.client === "object" && Number.isFinite(site.client.id) && site.client.id > 0) {
    return site.client.id;
  }
  return null;
}

function siteClientName(site: Site, clientNameById: Record<number, string>): string {
  if (site.client && typeof site.client === "object" && site.client.name?.trim()) return site.client.name.trim();
  const id = siteClientId(site);
  if (id && clientNameById[id]) return clientNameById[id];
  return "—";
}

type Props = {
  siteId: number;
};

export function SiteDetailScreen({ siteId }: Props) {
  const t = useTranslations("Dashboard.sites");
  const tNav = useTranslations("Dashboard.sidebar");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const tCommon = useTranslations("Dashboard.common");
  const tabsStorageKey = useTabOrderStorageKey("siteDetail");
  const [clientNameById, setClientNameById] = React.useState<Record<number, string>>({});
  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [
      { id: "details", label: tCommon("relatedList.overview") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [tAudit, tCommon],
  );

  const related = React.useMemo<RelatedListNavItem[]>(
    () => [
      { id: "attachments", label: tCommon("attachmentsTab.title") },
      { id: "notes", label: tCommon("notesTab.title") },
      { id: "history-quotations", label: tCommon("historyTab.categories.quotations"), defaultOpen: false },
    ],
    [tCommon],
  );

  const { activeTab, changeTab } = useRelatedListDetailTabs({
    tabIds: detailTabs.map((x) => x.id),
    relatedIds: related.map((x) => x.id),
    defaultTab: "details",
  });

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchClientsPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of items) {
            mapped[row.id] = row.name;
          }
          setClientNameById(mapped);
        }
      } catch {
        if (!cancelled) {
          setClientNameById({});
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <EntityDetailScreen
      entityId={siteId}
      listSection="sites"
      listRoute={routes.dashboard.sites}
      loadError={t("detailLoadError")}
      fetch={fetchSite}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("sites"), href: routes.dashboard.sites },
            { label: detail.site_name },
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
          ariaLabel={tAudit("tabTimeline")}
          panelIdPrefix="site-detail-tab"
        />
      }
      actions={({ listBack }) => (
        <EntityDetailEditButton
          label={t("detail.editWithIcon")}
          listBack={listBack}
          fallbackRoute={routes.dashboard.sites}
        />
      )}
      renderSurface={({ detail, loading, error, retry, dateFmt }) => (
        <div
          role="tabpanel"
          id={`site-detail-tab-${activeTab}`}
          aria-labelledby={`site-detail-tab-trigger-${activeTab}`}
          className={entityDetailTabPanelClassName}
        >
          {loading ? (
            <EntityDetailLoadingSkeleton />
          ) : error ? (
            <EntityDetailErrorState message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "details" ? (
            <EntityRelatedListLayout
              scope="site"
              sections={related.map((s) => ({
                ...s,
                render: () => {
                  switch (s.id) {
                    case "attachments":
                      return <SiteAttachmentsTab detail={detail} onSaved={retry} />;
                    case "notes":
                      return <EntityNotesTab detailPath={SITE_PATHS.detail(detail.id)} />;
                    case "history-quotations":
                      return <EntityHistoryCategorySection scope={{ kind: "site", id: detail.id }} category="quotations" />;
                    default:
                      return null;
                  }
                },
              }))}
              overview={
            <SiteDetailBody
              detail={detail}
              dateFmt={dateFmt}
              onSaved={retry}
              businessCardFields={[
                { key: "name", label: t("fields.siteName"), value: detailCardText(detail.site_name) },
                {
                  key: "client",
                  label: t("fields.client"),
                  value: detailCardText(
                    siteClientName(detail, clientNameById) || detailCardRefName(detail.client),
                  ),
                },
                {
                  key: "status",
                  label: t("fields.status"),
                  value: detail.is_active ? t("status.active") : t("status.inactive"),
                },
              ]}
            />
              }
            />
          ) : detail && activeTab === "timeline" ? (
            <EntityAuditTimeline
              module={AUDIT_TRAIL_MODULES.site}
              objectId={detail.id}
              dateFmt={dateFmt}
            />
          ) : null}
        </div>
      )}
    />
  );
}