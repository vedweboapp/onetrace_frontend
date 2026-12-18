"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { deleteGroup, fetchGroup } from "@/features/groups/api/group.api";
import { GROUP_PATHS } from "@/features/groups/api/group.paths";
import {
  GroupDetailBody,
  type GroupLinkedItemAddPayload,
} from "@/features/groups/components/group-detail-body";
import type { Group } from "@/features/groups/types/group.types";
import {
  buildGroupNavBreadcrumbSegments,
  renameGroupNavTrailEntry,
  syncGroupNavTrailForDetail,
  type GroupNavTrailEntry,
} from "@/features/groups/utils/group-breadcrumb.util";
import { resolveParentGroupId } from "@/features/groups/utils/group-parent-payload.util";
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
  EntityPathBreadcrumb,
  type EntityPathSegment,
} from "@/shared/components/layout/entity-path-breadcrumb";

type Props = {
  groupId: number;
  /** Embed inside quote Parts & Labour — keep detail flow in-host. */
  embedded?: boolean;
  /** Back target when embedded (quote section URL). */
  listBackHref?: string;
  addActionLabel?: string;
  onAddLinkedItem?: (payload: GroupLinkedItemAddPayload) => void;
  onAddManyLinkedItems?: (payloads: GroupLinkedItemAddPayload[]) => void;
  onOpenGroup?: (id: number) => void;
  onBackToList?: () => void;
};

export function GroupDetailScreen({
  groupId,
  embedded = false,
  listBackHref,
  addActionLabel,
  onAddLinkedItem,
  onAddManyLinkedItems,
  onOpenGroup,
  onBackToList,
}: Props) {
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
  const [navDetail, setNavDetail] = React.useState<Group | null>(null);

  const catalogueLabel = tMaterials("tabs.groups");

  const applyTrail = React.useCallback(
    (trail: GroupNavTrailEntry[]) => {
      const segments = buildGroupNavBreadcrumbSegments(catalogueLabel, trail);
      if (!embedded || !onBackToList) {
        setPathSegments(segments);
        return;
      }
      setPathSegments(
        segments.map((segment, index) => {
          if (index === 0) {
            return {
              ...segment,
              href: undefined,
              onClick: () => onBackToList(),
            };
          }
          const trailEntry = trail[index - 1];
          if (!trailEntry || !onOpenGroup) return segment;
          return {
            ...segment,
            href: undefined,
            onClick: () => onOpenGroup(trailEntry.id),
          };
        }),
      );
    },
    [catalogueLabel, embedded, onBackToList, onOpenGroup],
  );

  const handleDetailChange = React.useCallback(
    (detail: Group | null) => {
      if (!detail) return;
      applyTrail(syncGroupNavTrailForDetail(detail));
      setNavDetail(detail);
    },
    [applyTrail],
  );

  // Deep link / refresh on a subgroup: hydrate parent name so crumbs stay
  // Catalogue / group1 / subgroup1 instead of Catalogue / #id / subgroup1.
  React.useEffect(() => {
    if (!navDetail) return;
    const parentIdRaw = resolveParentGroupId(navDetail.parent);
    const parentId = Number(parentIdRaw);
    if (!Number.isFinite(parentId) || parentId <= 0) return;
    const trail = syncGroupNavTrailForDetail(navDetail);
    const parentRow = trail.find((row) => row.id === parentId);
    if (!parentRow || !parentRow.name.startsWith("#")) return;
    let cancelled = false;
    void fetchGroup(parentId)
      .then((parent) => {
        if (cancelled) return;
        applyTrail(renameGroupNavTrailEntry(parent.id, parent.name));
      })
      .catch(() => {
        /* keep placeholder name */
      });
    return () => {
      cancelled = true;
    };
  }, [navDetail, applyTrail]);

  async function confirmDelete() {
    if (!detailForDelete) return;
    setDeleting(true);
    try {
      await deleteGroup(detailForDelete.id);
      toastSuccess(t("deletedToast"));
      if (embedded && onBackToList) onBackToList();
      else router.push(routes.dashboard.groups);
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

  return (
    <EntityDetailScreen
      entityId={groupId}
      listSection="groups"
      listRoute={routes.dashboard.groups}
      listBackHref={listBackHref}
      onBack={embedded ? onBackToList : undefined}
      loadError={t("detailLoadError")}
      fetch={fetchGroup}
      onDetailChange={handleDetailChange}
      getTitle={() => <EntityPathBreadcrumb segments={pathSegments} />}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      headerExtension={
        embedded ? undefined : (
        <CustomizableAppTabs
          tabs={detailTabs}
          value={activeTab}
          onValueChange={setActiveTab}
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.backAria")}
          panelIdPrefix="group-detail-tab"
          className="-mx-1 px-1 sm:-mx-0 sm:px-0"
        />
        )
      }
      actions={embedded ? undefined : ({ detail, listBack }) => (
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
        !embedded && activeTab === "attachments" ? (
          <GroupAttachmentsTab detail={detail} onSaved={retry} />
        ) : !embedded && activeTab === "notes" ? (
          <EntityNotesTab detailPath={GROUP_PATHS.detail(detail.id)} />
        ) : !embedded && activeTab === "timeline" ? (
          <EntityAuditTimeline
            module={AUDIT_TRAIL_MODULES.group}
            objectId={detail.id}
            dateFmt={dateFmt}
          />
        ) : (
          <GroupDetailBody
            detail={detail}
            dateFmt={dateFmt}
            onSaved={retry}
            embedded={embedded}
            addActionLabel={addActionLabel}
            onAddLinkedItem={onAddLinkedItem}
            onAddManyLinkedItems={onAddManyLinkedItems}
            onOpenSubgroup={
              embedded && onOpenGroup
                ? (id) => {
                    onOpenGroup(id);
                  }
                : undefined
            }
          />
        )
      }
    </EntityDetailScreen>
  );
}
