"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchMaterialRequest, updateMaterialRequestAttachments } from "@/features/material-requests/api/material-request.api";
import { MATERIAL_REQUEST_PATHS } from "@/features/material-requests/api/material-request.paths";
import { MaterialRequestDetailBody } from "@/features/material-requests/components/material-request-detail-body";
import { MaterialRequestDispatchesTab } from "@/features/material-requests/components/material-request-dispatches-tab";
import type { MaterialRequestDetail } from "@/features/material-requests/types/material-request.types";
import {
  materialRequestJobLabel,
  materialRequestWorkerLabel,
  nestedId,
} from "@/features/material-requests/utils/material-request-nested-fields.util";
import { loadTechnicianOptions } from "@/features/jobs/utils/load-technician-options.util";
import { MaterialRequestAttachmentsTab } from "./material-request-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import { useDropdownCatalogEpoch } from "@/shared/catalog/use-dropdown-catalog-epoch";
import { useMaterialStatusCatalog } from "@/features/material-status/hooks/use-material-status-catalog";
import {
  EntityDetailErrorState,
  EntityDetailLoadingSkeleton,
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
import { buildPathWithStoredBack } from "@/shared/utils/detail-from-list.util";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { AppButton } from "@/shared/ui";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";

type Props = {
  materialRequestId: number;
};

export function MaterialRequestDetailScreen({ materialRequestId }: Props) {
  const catalogEpoch = useDropdownCatalogEpoch(["users"]);
  const t = useTranslations("Dashboard.materialRequests");
  const tNav = useTranslations("Dashboard.sidebar");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const tCommon = useTranslations("Dashboard.common");
  const router = useRouter();
  const pathname = usePathname();
  const tabsStorageKey = useTabOrderStorageKey("materialRequestDetail");
  const dueFmt = React.useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  const [workerNames, setWorkerNames] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const options = await loadTechnicianOptions();
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of options) {
            const id = Number.parseInt(row.value, 10);
            if (Number.isFinite(id)) mapped[id] = row.label;
          }
          setWorkerNames(mapped);
        }
      } catch {
        if (!cancelled) setWorkerNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogEpoch]);

  const { labelFor: statusLabel, rowFor: statusRowFor, options: statusOptions } = useMaterialStatusCatalog();

  const detailTabs = React.useMemo(
    () => [
      { id: "overview", label: t("detail.tabOverview") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [t, tAudit],
  );

  const related = React.useMemo<RelatedListNavItem[]>(
    () => [
      { id: "dispatches", label: t("detail.tabDispatches") },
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
    <EntityDetailScreen<MaterialRequestDetail>
      entityId={materialRequestId}
      listSection="material-requests"
      listRoute={routes.dashboard.materialRequests}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      loadError={t("detailLoadError")}
      fetch={fetchMaterialRequest}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("materialRequests"), href: routes.dashboard.materialRequests },
            { label: detail.request_number },
          ]}
        />
      )}
      showSummary={activeTab === "overview"}
      summary={(detail) => {
        const workerId = nestedId(detail.worker_name);
        return (
          <DetailBusinessCard
            avatar={<DetailBusinessCardAvatar label={detail.request_number || "Request"} />}
            title={detail.request_number}
            fields={[
              {
                key: "number",
                label: t("table.requestNumber"),
                value: detailCardText(detail.request_number),
              },
              {
                key: "job",
                label: t("table.jobName"),
                value: materialRequestJobLabel(detail),
              },
              {
                key: "worker",
                label: t("fields.workerName"),
                value: materialRequestWorkerLabel(
                  detail.worker_name,
                  workerId != null ? workerNames[workerId] : undefined,
                ),
              },
              {
                key: "requestedDate",
                label: t("fields.requestedDate"),
                value: formatFlexibleApiDate(detail.requested_date, dueFmt) || "—",
              },
              {
                key: "status",
                label: t("fields.status"),
                value: detailCardText(statusLabel(detail.status)),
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
          ariaLabel={t("detail.tabsAria")}
          panelIdPrefix="material-request-detail-tab"
        />
      }
      actions={({ listBack }) => (
        <div className="flex flex-wrap items-center gap-2">
          <AppButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() =>
              router.push(buildPathWithStoredBack(`${pathname}/dispatch`, listBack))
            }
          >
            {t("actions.dispatch")}
          </AppButton>
        </div>
      )}
      renderSurface={({ detail, loading, error, retry, dateFmt }) => (
        <div
          role="tabpanel"
          id={`material-request-detail-tab-${activeTab}`}
          aria-labelledby={`material-request-detail-tab-trigger-${activeTab}`}
          className={entityDetailTabPanelClassName}
        >
          {loading ? (
            <EntityDetailLoadingSkeleton />
          ) : error ? (
            <EntityDetailErrorState message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "overview" ? (
            (() => {
              const workerId =
                typeof detail.worker_name === "number"
                  ? detail.worker_name
                  : detail.worker_name && typeof detail.worker_name === "object"
                    ? detail.worker_name.id
                    : undefined;
              return (
                <EntityRelatedListLayout
                  scope="materialRequest"
                  overview={
                    <MaterialRequestDetailBody
                      detail={detail}
                      workerName={workerId != null ? workerNames[workerId] : undefined}
                      dateFmt={dateFmt}
                      dueFmt={dueFmt}
                      statusLabel={statusLabel(detail.status)}
                      statusRow={statusRowFor(detail.status)}
                      statusOptions={statusOptions}
                      onSaved={retry}
                    />
                  }
                  sections={related.map((s) => ({
                    ...s,
                    render: () =>
                      s.id === "dispatches" ? (
                        <MaterialRequestDispatchesTab materialRequestId={detail.id} />
                      ) : s.id === "attachments" ? (
                        <MaterialRequestAttachmentsTab detail={detail} onSaved={retry} />
                      ) : (
                        <EntityNotesTab detailPath={MATERIAL_REQUEST_PATHS.detail(detail.id)} />
                      ),
                  }))}
                />
              );
            })()
          ) : detail && activeTab === "timeline" ? (
            <EntityAuditTimeline
              module={AUDIT_TRAIL_MODULES.materialRequest}
              objectId={detail.id}
              dateFmt={dateFmt}
            />
          ) : null}
        </div>
      )}
    />
  );
}