"use client";

import * as React from "react";
import { ScanBarcode } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import {
  deleteCompositeItem,
  fetchCompositeItem,
} from "@/features/composite-items/api/composite-item.api";
import { updateItemAttachments } from "@/features/items/api/item.api";
import { ITEM_PATHS } from "@/features/items/api/item.paths";
import type { CompositeItem } from "@/features/composite-items/types/composite-item.types";
import { ItemDetailBody } from "@/features/items/components/item-detail-body";
import { useBarcodeJobsStore } from "@/features/items/store/barcode-jobs.store";
import { BarcodePrintTemplateModal } from "@/features/items/components/barcode-print-template-modal";
import { CompositeItemAttachmentsTab } from "./composite-item-attachments-tab";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailDeleteEditActions,
  EntityDetailScreen,
  EntityRelatedListLayout,
  RelatedListTabsHeader,
  useRelatedListDetailTabs,
  type RelatedListNavItem,
} from "@/shared/components/entity";
import { routes } from "@/shared/config/routes";
import { toastSuccess } from "@/shared/feedback/app-toast";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { AppButton, ConfirmDialog, type AppTabItem } from "@/shared/ui";
import {
  DetailBusinessCard,
  DetailBusinessCardAvatar,
} from "@/shared/components/layout/detail-business-card";
import {
  detailCardRefName,
  detailCardText,
} from "@/shared/components/layout/detail-business-card-fields.util";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";

type Props = {
  itemId: number;
};

export function CompositeItemDetailScreen({ itemId }: Props) {
  const t = useTranslations("Dashboard.compositeItems");
  const tItems = useTranslations("Dashboard.items");
  const tMaterials = useTranslations("Dashboard.materials");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const tabsStorageKey = useTabOrderStorageKey("compositeItemDetail");
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [detailForDelete, setDetailForDelete] = React.useState<CompositeItem | null>(null);
  const barcodeStarting = useBarcodeJobsStore((s) => s.starting);
  const startBarcodeGeneration = useBarcodeJobsStore((s) => s.startGeneration);
  const [barcodeModalOpen, setBarcodeModalOpen] = React.useState(false);
  const [barcodeTargetId, setBarcodeTargetId] = React.useState<number | null>(null);

  async function confirmDelete() {
    if (!detailForDelete) return;
    setDeleting(true);
    try {
      await deleteCompositeItem(detailForDelete.id);
      toastSuccess(t("deletedToast"));
      router.push(routes.dashboard.compositeItems);
    } finally {
      setDeleting(false);
    }
  }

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
    ],
    [tCommon],
  );

  const { activeTab, changeTab } = useRelatedListDetailTabs({
    tabIds: detailTabs.map((x) => x.id),
    relatedIds: related.map((x) => x.id),
    defaultTab: "details",
  });

  return (
    <EntityDetailScreen
      entityId={itemId}
      listSection="composite-items"
      listRoute={routes.dashboard.compositeItems}
      loadError={t("loadError")}
      fetch={fetchCompositeItem}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            {
              label: tMaterials("tabs.compositeItems"),
              href: routes.dashboard.compositeItems,
            },
            { label: detail.name },
          ]}
        />
      )}
      labels={{
        metaTitle: tItems("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: tItems("detail.retry"),
      }}
      showSummary={activeTab === "details"}
      summary={(detail) => (
        <DetailBusinessCard
          avatar={<DetailBusinessCardAvatar label={detail.name} />}
          title={detail.name}
          fields={[
            { key: "name", label: t("table.name"), value: detailCardText(detail.name) },
            { key: "sku", label: t("modal.sku"), value: detailCardText(detail.sku) },
            { key: "upc", label: "UPC", value: detailCardText(detail.upc) },
            {
              key: "sell",
              label: tItems("table.prices"),
              value: detailCardText(detail.selling_price),
            },
          ]}
        />
      )}
      headerExtension={
        <RelatedListTabsHeader
          sections={related}
          tabs={detailTabs}
          value={activeTab}
          onValueChange={changeTab}
          overviewTabId="details"
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.backAria")}
          panelIdPrefix="composite-item-detail-tab"
        />
      }
      actions={({ detail, listBack }) => (
        <div className="flex items-center gap-2">
          <AppButton
            type="button"
            variant="secondary"
            size="sm"
            loading={barcodeStarting}
            disabled={barcodeStarting}
            onClick={() => {
              setBarcodeTargetId(detail.id);
              setBarcodeModalOpen(true);
            }}
          >
            <ScanBarcode className="size-3.5" aria-hidden />
            {tItems("barcode.generateSingle")}
          </AppButton>
          <EntityDetailDeleteEditActions
            deleteLabel={t("delete")}
            onDelete={() => {
              setDetailForDelete(detail);
              setDeleteOpen(true);
            }}
            label={t("edit")}
            listBack={listBack}
            fallbackRoute={routes.dashboard.compositeItems}
          />
        </div>
      )}
      footer={
        <>
          <BarcodePrintTemplateModal
            open={barcodeModalOpen}
            itemCount={1}
            loading={barcodeStarting}
            onClose={() => setBarcodeModalOpen(false)}
            onConfirm={(template) => {
              setBarcodeModalOpen(false);
              if (barcodeTargetId == null) return;
              void startBarcodeGeneration(
                [barcodeTargetId],
                {
                  readyToast: tItems("barcode.readyToast"),
                  failedToast: tItems("barcode.failedToast"),
                },
                template,
              );
            }}
          />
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
        </>
      }
    >
      {({ detail, dateFmt, retry }) =>
        activeTab === "timeline" ? (
          <EntityAuditTimeline
            module={AUDIT_TRAIL_MODULES.compositeItem}
            objectId={detail.id}
            dateFmt={dateFmt}
          />
        ) : (
          <EntityRelatedListLayout
            scope="compositeItem"
            overview={<ItemDetailBody detail={detail} dateFmt={dateFmt} onSaved={retry} />}
            sections={related.map((s) => ({
              ...s,
              render: () =>
                s.id === "attachments" ? (
                  <CompositeItemAttachmentsTab detail={detail} onSaved={retry} />
                ) : (
                  <EntityNotesTab detailPath={ITEM_PATHS.detail(detail.id)} />
                ),
            }))}
          />
        )
      }
    </EntityDetailScreen>
  );
}