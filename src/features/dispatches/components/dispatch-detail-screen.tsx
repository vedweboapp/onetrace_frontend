"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { fetchDispatch, updateDispatchAttachments } from "@/features/dispatches/api/dispatch.api";
import { DISPATCH_PATHS } from "@/features/dispatches/api/dispatch.paths";
import { DispatchDetailBody } from "@/features/dispatches/components/dispatch-detail-body";
import type { DispatchDetail } from "@/features/dispatches/types/dispatch.types";
import { dispatchWorkerLabel } from "@/features/dispatches/utils/dispatch-display.util";
import { dispatchTotalQty } from "@/features/dispatches/utils/dispatch-normalize.util";
import { DispatchAttachmentsTab } from "./dispatch-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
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
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import type { AppTabItem } from "@/shared/ui";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";

type Props = {
  dispatchId: number;
};

export function DispatchDetailScreen({ dispatchId }: Props) {
  const t = useTranslations("Dashboard.dispatches");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tabsStorageKey = useTabOrderStorageKey("dispatchDetail");
  const dueFmt = React.useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [{ id: "details", label: tCommon("relatedList.overview") }],
    [tCommon],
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
    <EntityDetailScreen<DispatchDetail>
      entityId={dispatchId}
      listSection="dispatches"
      listRoute={routes.dashboard.dispatches}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      loadError={t("detailLoadError")}
      fetch={fetchDispatch}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("dispatches"), href: routes.dashboard.dispatches },
            { label: detail.dispatch_order_number },
          ]}
        />
      )}
      showSummary={activeTab === "details"}
      summary={(detail) => (
        <DetailBusinessCard
          avatar={
            <DetailBusinessCardAvatar label={detail.dispatch_order_number || "Dispatch"} />
          }
          title={detail.dispatch_order_number}
          fields={[
            {
              key: "number",
              label: t("fields.dispatchId"),
              value: detailCardText(detail.dispatch_order_number),
            },
            {
              key: "date",
              label: t("fields.dispatchDate"),
              value: formatFlexibleApiDate(detail.dispatch_date, dueFmt) || "—",
            },
            {
              key: "worker",
              label: t("table.workerName"),
              value: dispatchWorkerLabel(detail.worker_name),
            },
            {
              key: "materialRequest",
              label: t("fields.materialRequest"),
              value: detailCardText(
                detail.material_request_number ||
                  (detail.material_request_id ? `#${detail.material_request_id}` : null),
              ),
            },
            {
              key: "qty",
              label: t("table.qty"),
              value: `${dispatchTotalQty(detail)} ${t("units")}`,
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
          panelIdPrefix="dispatch-detail-tab"
        />
      }
    >
      {({ detail, dateFmt, retry }) => (
        <EntityRelatedListLayout
          scope="dispatch"
          overview={<DispatchDetailBody detail={detail} dateFmt={dateFmt} dueFmt={dueFmt} />}
          sections={related.map((s) => ({
            ...s,
            render: () =>
              s.id === "attachments" ? (
                <DispatchAttachmentsTab detail={detail} onSaved={retry} />
              ) : (
                <EntityNotesTab detailPath={DISPATCH_PATHS.detail(detail.id)} />
              ),
          }))}
        />
      )}
    </EntityDetailScreen>
  );
}