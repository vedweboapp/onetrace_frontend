"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { deleteGroup, fetchGroup, updateGroupAttachments } from "@/features/groups/api/group.api";
import { GROUP_PATHS } from "@/features/groups/api/group.paths";
import { GroupDetailBody } from "@/features/groups/components/group-detail-body";
import { GroupSubgroupsTab } from "@/features/groups/components/group-subgroups-tab";
import type { Group } from "@/features/groups/types/group.types";
import { GroupAttachmentsTab } from "./group-attachments-tab";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailDeleteEditActions,
  EntityDetailScreen,
} from "@/shared/components/entity";
import { routes } from "@/shared/config/routes";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { ConfirmDialog, CustomizableAppTabs, type AppTabItem } from "@/shared/ui";
import {
  DetailBusinessCard,
  DetailBusinessCardAvatar,
} from "@/shared/components/layout/detail-business-card";
import { detailCardText } from "@/shared/components/layout/detail-business-card-fields.util";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";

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

  async function confirmDelete() {
    if (!detailForDelete) return;
    setDeleting(true);
    try {
      await deleteGroup(detailForDelete.id);
      toastSuccess(t("deletedToast"));
      router.push(routes.dashboard.groups);
    } catch (error) {
      toastApiError(error, t("loadError"));
    } finally {
      setDeleting(false);
    }
  }

  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [
      { id: "details", label: tAudit("tabDetails") },
      { id: "subgroups", label: t("detail.tabSubgroups") },
      { id: "attachments", label: tCommon("attachmentsTab.title") },
      { id: "notes", label: tCommon("notesTab.title") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [t, tAudit, tCommon],
  );

  return (
    <EntityDetailScreen
      entityId={groupId}
      listSection="groups"
      listRoute={routes.dashboard.groups}
      loadError={t("detailLoadError")}
      fetch={fetchGroup}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tMaterials("tabs.groups"), href: routes.dashboard.groups },
            { label: detail.name },
          ]}
        />
      )} 
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      summary={(detail) => (
        <DetailBusinessCard
          avatar={<DetailBusinessCardAvatar label={detail.name} />}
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
      )}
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
    >
      {({ detail, dateFmt, retry }) =>
        activeTab === "subgroups" ? (
          <GroupSubgroupsTab detail={detail} onSaved={retry} />
        ) : activeTab === "attachments" ? (
          <GroupAttachmentsTab detail={detail} onSaved={retry} />
        ) : activeTab === "notes" ? (
          <EntityNotesTab detailPath={GROUP_PATHS.detail(detail.id)} />
        ) : activeTab === "timeline" ? (
          <EntityAuditTimeline
            module={AUDIT_TRAIL_MODULES.group}
            objectId={detail.id}
            dateFmt={dateFmt}
          />
        ) : (
          <GroupDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />
        )
      }
    </EntityDetailScreen>
  );
}