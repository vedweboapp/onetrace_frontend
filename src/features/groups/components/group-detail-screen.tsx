"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { deleteGroup, fetchGroup } from "@/features/groups/api/group.api";
import { GROUP_PATHS } from "@/features/groups/api/group.paths";
import { GroupDetailBody } from "@/features/groups/components/group-detail-body";
import type { Group } from "@/features/groups/types/group.types";
import { buildGroupBreadcrumbSegments } from "@/features/groups/utils/group-breadcrumb.util";
import { GroupAttachmentsTab } from "./group-attachments-tab";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailDeleteEditActions,
  EntityDetailErrorState,
  EntityDetailLoadingSkeleton,
  EntityDetailScreen,
} from "@/shared/components/entity";
import { routes } from "@/shared/config/routes";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { ConfirmDialog, CustomizableAppTabs, type AppTabItem } from "@/shared/ui";
import { DetailBusinessCard } from "@/shared/components/layout/detail-business-card";
import { detailCardText } from "@/shared/components/layout/detail-business-card-fields.util";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import {
  EntityPathBreadcrumb,
  type EntityPathSegment,
} from "@/shared/components/layout/entity-path-breadcrumb";

type Props = {
  groupId: number;
};

export function GroupDetailScreen({ groupId }: Props) {
  const t = useTranslations("Dashboard.groups");
  const tMaterials = useTranslations("Dashboard.materials");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const tabsStorageKey = useTabOrderStorageKey("groupDetail");
  const [activeTab, setActiveTab] = React.useState("details");
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [detailForDelete, setDetailForDelete] = React.useState<Group | null>(null);
  const [pathSegments, setPathSegments] = React.useState<EntityPathSegment[]>([
    { label: tMaterials("tabs.groups"), href: routes.dashboard.groups },
  ]);
  const [loadedDetail, setLoadedDetail] = React.useState<Group | null>(null);

  async function confirmDelete() {
    if (!detailForDelete) return;
    setDeleting(true);
    try {
      await deleteGroup(detailForDelete.id);
      toastSuccess(t("deletedToast"));
      const parentHref = pathSegments.length > 2 ? pathSegments[pathSegments.length - 2]?.href : null;
      router.push(parentHref || routes.dashboard.groups);
    } catch (error) {
      toastApiError(error, t("loadError"));
    } finally {
      setDeleting(false);
    }
  }

  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [
      { id: "details", label: tAudit("tabDetails") },
      { id: "attachments", label: tCommon("attachmentsTab.title") },
      { id: "notes", label: tCommon("notesTab.title") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [tAudit, tCommon],
  );
  const allowedTabIds = React.useMemo(() => new Set(detailTabs.map((tab) => tab.id)), [detailTabs]);

  React.useEffect(() => {
    if (!allowedTabIds.has(activeTab)) setActiveTab("details");
  }, [activeTab, allowedTabIds]);

  React.useEffect(() => {
    if (!loadedDetail) return;
    let cancelled = false;
    void (async () => {
      const segments = await buildGroupBreadcrumbSegments(
        loadedDetail,
        tMaterials("tabs.groups"),
      );
      if (!cancelled) setPathSegments(segments);
    })();
    return () => {
      cancelled = true;
    };
  }, [loadedDetail, tMaterials]);

  return (
    <EntityDetailScreen
      entityId={groupId}
      listSection="groups"
      listRoute={routes.dashboard.groups}
      loadError={t("detailLoadError")}
      fetch={fetchGroup}
      onDetailChange={setLoadedDetail}
      getTitle={() => <EntityPathBreadcrumb segments={pathSegments} />}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      headerExtension={
        <CustomizableAppTabs
          tabs={detailTabs}
          value={activeTab}
          onValueChange={setActiveTab}
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.backAria")}
          panelIdPrefix="group-detail-tab"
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
          fallbackRoute={routes.dashboard.groups}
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
          id={`group-detail-tab-${activeTab}`}
          aria-labelledby={`group-detail-tab-trigger-${activeTab}`}
          className={entityDetailTabPanelClassName}
        >
          {loading ? (
            <EntityDetailLoadingSkeleton />
          ) : error ? (
            <EntityDetailErrorState message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "details" ? (
            <div>
              <div className="px-0 pb-3 pt-1 sm:pb-4">
                <DetailBusinessCard
                  title={detail.name}
                  fields={[
                    { key: "name", label: t("table.name"), value: detailCardText(detail.name) },
                    {
                      key: "items",
                      label: t("table.itemCount"),
                      value: detailCardText(detail.items?.length ?? 0),
                    },
                    {
                      key: "subgroups",
                      label: t("detail.subgroupCount"),
                      value: detailCardText(detail.subgroups?.length ?? 0),
                    },
                    {
                      key: "status",
                      label: t("table.status"),
                      value: detail.is_active ? t("statusActive") : t("statusInactive"),
                    },
                    { key: "id", label: t("detail.metaGroupId"), value: `#${detail.id}` },
                  ]}
                />
              </div>
              <GroupDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />
            </div>
          ) : detail && activeTab === "attachments" ? (
            <GroupAttachmentsTab detail={detail} onSaved={retry} />
          ) : detail && activeTab === "notes" ? (
            <EntityNotesTab detailPath={GROUP_PATHS.detail(detail.id)} />
          ) : detail && activeTab === "timeline" ? (
            <EntityAuditTimeline
              module={AUDIT_TRAIL_MODULES.group}
              objectId={detail.id}
              dateFmt={dateFmt}
            />
          ) : null}
        </div>
      )}
    />
  );
}
