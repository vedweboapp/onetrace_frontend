"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { fetchDispatchReturnRequest, approveReturnRequest, rejectReturnRequest, updateReturnRequestAttachments } from "@/features/dispatches/api/dispatch.api";
import { DISPATCH_RETURN_REQUEST_PATHS } from "@/features/dispatches/api/dispatch.paths";
import { toastSuccess, toastError, getApiErrorDisplayMessage } from "@/shared/feedback/app-toast";
import { ReturnToStockDetailBody } from "@/features/dispatches/components/return-to-stock-detail-body";
import type { DispatchReturnRequest } from "@/features/dispatches/types/dispatch.types";
import { dispatchWorkerLabel } from "@/features/dispatches/utils/dispatch-display.util";
import { ReturnRequestAttachmentsTab } from "./return-request-attachments-tab";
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
import { AppButton, type AppTabItem } from "@/shared/ui";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";

type Props = {
  requestId: number;
};

export function ReturnToStockDetailScreen({ requestId }: Props) {
  const t = useTranslations("Dashboard.dispatches");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tabsStorageKey = useTabOrderStorageKey("returnToStockDetail");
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
    <EntityDetailScreen<DispatchReturnRequest>
      entityId={requestId}
      listSection="return-to-stock"
      listRoute={routes.dashboard.returnToStock}
      labels={{
        metaTitle: t("return.detail.metaTitle"),
        backAria: t("return.detail.backAria"),
        retry: t("detail.retry"),
      }}
      loadError={t("return.loadListError")}
      fetch={fetchDispatchReturnRequest}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("returnToStock"), href: routes.dashboard.returnToStock },
            { label: detail.request_number },
          ]}
        />
      )}
      subtitle={(detail) => dispatchReturnWorkerSubtitle(detail)}
      showSummary={activeTab === "details"}
      summary={(detail) => {
        const statusLabel =
          detail.status === "pending"
            ? t("return.statusReturnRequest")
            : detail.status === "completed"
              ? t("return.statusReturnedToStock")
              : detail.status === "rejected"
                ? t("return.statusRejected")
                : detailCardText(detail.status);
        const lines = detail.lines ?? [];
        const qty = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
        return (
          <DetailBusinessCard
            avatar={<DetailBusinessCardAvatar label={detail.request_number || "Return"} />}
            title={detail.request_number}
            fields={[
              {
                key: "number",
                label: t("return.detail.requestNumber"),
                value: detailCardText(detail.request_number),
              },
              {
                key: "worker",
                label: t("table.workerName"),
                value: dispatchWorkerLabel(detail.worker_name ?? detail.worker),
              },
              {
                key: "status",
                label: t("table.status"),
                value: statusLabel,
              },
              {
                key: "requestedAt",
                label: t("return.detail.requestedAt"),
                value: formatFlexibleApiDate(detail.requested_at, dueFmt) || "—",
              },
              {
                key: "items",
                label: t("return.list.items"),
                value: t("return.card.items", { count: lines.length, qty }),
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
          overviewTabId="details"
          storageKey={tabsStorageKey}
          ariaLabel={t("return.detail.backAria")}
          panelIdPrefix="return-detail-tab"
        />
      }
      actions={({ detail, retry }) =>
        detail.status === "pending" ? (
          <ReturnRequestActionButtons
            id={detail.id}
            onRefresh={retry}
          />
        ) : null
      }
    >
      {({ detail, retry }) => (
        <EntityRelatedListLayout
          scope="returnToStock"
          overview={<ReturnToStockDetailBody detail={detail} dueFmt={dueFmt} />}
          sections={related.map((s) => ({
            ...s,
            render: () =>
              s.id === "attachments" ? (
                <ReturnRequestAttachmentsTab detail={detail} onSaved={retry} />
              ) : (
                <EntityNotesTab detailPath={DISPATCH_RETURN_REQUEST_PATHS.detail(detail.id)} />
              ),
          }))}
        />
      )}
    </EntityDetailScreen>
  );
}

function dispatchReturnWorkerSubtitle(detail: DispatchReturnRequest): string {
  const worker = detail.worker_name;
  if (typeof worker === "object" && worker?.name?.trim()) return worker.name.trim();
  return "";
}

// ---------------------------------------------------------------------------
// Header action buttons (approve / reject) — only rendered when status=pending
// ---------------------------------------------------------------------------
function ReturnRequestActionButtons({
  id,
  onRefresh,
}: {
  id: number;
  onRefresh: () => void;
}) {
  const [approving, setApproving] = React.useState(false);
  const [rejecting, setRejecting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleApprove() {
    setApproving(true);
    setError(null);
    try {
      await approveReturnRequest(id);
      toastSuccess("Return request approved successfully");
      onRefresh();
    } catch (err: any) {
      const msg = getApiErrorDisplayMessage(err, "Failed to approve return request");
      setError(msg);
      toastError(msg);
    } finally {
      setApproving(false);
    }
  }

  async function handleReject() {
    setRejecting(true);
    setError(null);
    try {
      await rejectReturnRequest(id);
      toastSuccess("Return request rejected");
      onRefresh();
    } catch (err: any) {
      const msg = getApiErrorDisplayMessage(err, "Failed to reject return request");
      setError(msg);
      toastError(msg);
    } finally {
      setRejecting(false);
    }
  }

  const busy = approving || rejecting;

  return (
    <>
      {error && (
        <span className="mr-1 text-xs text-red-600 dark:text-red-400">{error}</span>
      )}

      {/* Reject — outlined */}
      <AppButton
        onClick={handleReject}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
      >
        {rejecting && (
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
        )}
        Reject
      </AppButton>

      {/* Approve — primary */}
      <AppButton
        onClick={handleApprove}
        disabled={busy}
      // className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {approving && (
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
        )}
        Approve
      </AppButton>
    </>
  );
}