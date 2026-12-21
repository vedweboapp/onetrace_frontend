"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { deleteItem, fetchItem, updateItemAttachments } from "@/features/items/api/item.api";
import { ITEM_PATHS } from "@/features/items/api/item.paths";
import { ItemDetailBody } from "@/features/items/components/item-detail-body";
import type { Item } from "@/features/items/types/item.types";
import { ItemAttachmentsTab } from "./item-attachments-tab";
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
  itemId: number;
};

export function ItemDetailScreen({ itemId }: Props) {
  const t = useTranslations("Dashboard.items");
  const tMaterials = useTranslations("Dashboard.materials");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const tabsStorageKey = useTabOrderStorageKey("itemDetail");
  const [activeTab, setActiveTab] = React.useState("details");
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [detailForDelete, setDetailForDelete] = React.useState<Item | null>(null);

  async function confirmDelete() {
    if (!detailForDelete) return;
    setDeleting(true);
    try {
      await deleteItem(detailForDelete.id);
      toastSuccess(t("deletedToast"));
      router.push(routes.dashboard.items);
    } catch (error) {
      toastApiError(error, t("deleteError"));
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
      entityId={itemId}
      listSection="items"
      listRoute={routes.dashboard.items}
      loadError={t("loadError")}
      fetch={fetchItem}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tMaterials("tabs.items"), href: routes.dashboard.items },
            { label: detail.name },
          ]}
        />
      )}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      showSummary={activeTab === "details"}
      summary={(detail) => (
        <DetailBusinessCard
          avatar={<DetailBusinessCardAvatar label={detail.name} />}
          title={detail.name}
          fields={[
            { key: "name", label: t("table.name"), value: detailCardText(detail.name) },
            { key: "sku", label: t("table.sku"), value: detailCardText(detail.sku) },
            {
              key: "type",
              label: t("table.itemType"),
              value: detailCardText(detail.item_type),
            },
            {
              key: "qty",
              label: t("table.quantity"),
              value: detailCardText(detail.quantity),
            },
            {
              key: "price",
              label: t("table.prices"),
              value: detailCardText(detail.selling_price),
            },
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
          panelIdPrefix="item-detail-tab"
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
          fallbackRoute={routes.dashboard.items}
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
          cancelLabel={t("cancel")}
          isBusy={deleting}
        />
      }
    >
      {({ detail, dateFmt, retry }) =>
        activeTab === "attachments" ? (
          <ItemAttachmentsTab detail={detail} onSaved={retry} />
        ) : activeTab === "notes" ? (
          <EntityNotesTab detailPath={ITEM_PATHS.detail(detail.id)} />
        ) : activeTab === "timeline" ? (
          <EntityAuditTimeline
            module={AUDIT_TRAIL_MODULES.item}
            objectId={detail.id}
            dateFmt={dateFmt}
          />
        ) : (
          <ItemDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />
        )
      }
    </EntityDetailScreen>
  );
}