"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchClientsPage } from "@/features/clients/api/client.api";
import { fetchContactsPage } from "@/features/contacts/api/contact.api";
import { formatContactName } from "@/features/contacts/utils/contact-name.util";
import { fetchInvoice, previewInvoicePdf, sendInvoice, updateInvoiceAttachments } from "@/features/invoices/api/invoice.api";
import { INVOICE_PATHS } from "@/features/invoices/api/invoice.paths";
import { InvoiceDetailBody } from "@/features/invoices/components/invoice-detail-body";
import { InvoiceExportDropdown } from "@/features/invoices/components/invoice-export-dropdown";
import type { InvoiceContactRef, InvoiceDetail } from "@/features/invoices/types/invoice.types";
import {
  invoiceClientLabel,
  invoiceJobOrProjectLabel,
  invoiceListAmount,
  nestedId,
  normalizeInvoiceStatus,
} from "@/features/invoices/utils/invoice-nested-fields.util";
import { formatMoneyDisplay } from "@/features/invoices/utils/invoice-money.util";
import { InvoiceAttachmentsTab } from "./invoice-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailEditButton,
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
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { AppButton } from "@/shared/ui";

type Props = {
  invoiceId: number;
};

export function InvoiceDetailScreen({ invoiceId }: Props) {
  const t = useTranslations("Dashboard.invoices");
  const tNav = useTranslations("Dashboard.sidebar");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const tCommon = useTranslations("Dashboard.common");
  const tabsStorageKey = useTabOrderStorageKey("invoiceDetail");
  useOrgCurrency();
  const dueFmt = React.useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    [],
  );

  const [previewing, setPreviewing] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [clientNames, setClientNames] = React.useState<Record<number, string>>({});
  const [contactNames, setContactNames] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items: clients } = await fetchClientsPage(1, 20, { is_active: true, dropdown: true }, { silent: true });
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of clients) mapped[row.id] = row.name;
          setClientNames(mapped);
        }
      } catch {
        if (!cancelled) setClientNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items: contacts } = await fetchContactsPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of contacts) {
            const label = formatContactName(row);
            if (label) mapped[row.id] = label;
          }
          setContactNames(mapped);
        }
      } catch {
        if (!cancelled) setContactNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const statusLabel = React.useCallback(
    (code: string | null | undefined) => {
      const norm = normalizeInvoiceStatus(code);
      if (norm === "draft") return t("status.draft");
      if (norm === "sent") return t("status.sent");
      if (norm === "paid") return t("status.paid");
      if (norm === "pending") return t("status.pending");
      if (norm === "overdue") return t("status.overdue");
      return code?.trim() || "—";
    },
    [t],
  );

  const detailTabs = React.useMemo(
    () => [
      { id: "overview", label: t("tabs.overview") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [t, tAudit],
  );

  const related = React.useMemo<RelatedListNavItem[]>(
    () => [
      { id: "lineItems", label: t("tabs.lineItems") },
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
    <EntityDetailScreen<InvoiceDetail>
      entityId={invoiceId}
      listSection="invoices"
      listRoute={routes.dashboard.invoices}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      loadError={t("detailLoadError")}
      fetch={fetchInvoice}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("invoices"), href: routes.dashboard.invoices },
            { label: detail.invoice_number },
          ]}
        />
      )}
      showSummary={activeTab === "overview"}
      summary={(detail) => {
        const clientId = nestedId(detail.client);
        return (
          <DetailBusinessCard
            avatar={<DetailBusinessCardAvatar label={detail.invoice_number || "Invoice"} />}
            title={detail.invoice_number}
            fields={[
              {
                key: "number",
                label: t("fields.invoiceNumber"),
                value: detailCardText(detail.invoice_number),
              },
              {
                key: "client",
                label: t("fields.clientName"),
                value: invoiceClientLabel(
                  detail.client,
                  clientId != null ? clientNames[clientId] : undefined,
                ),
              },
              {
                key: "project",
                label: t("fields.projectName"),
                value: invoiceJobOrProjectLabel(detail),
              },
              {
                key: "status",
                label: t("fields.status"),
                value: statusLabel(detail.status),
              },
              {
                key: "amount",
                label: t("table.amount"),
                value: formatMoneyDisplay(invoiceListAmount(detail)),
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
          ariaLabel={t("detail.backAria")}
          panelIdPrefix="invoice-detail-tab"
        />
      }
      actions={({ detail, listBack }) => (
        <div className="flex flex-wrap items-center gap-2">
          <AppButton
            type="button"
            variant="secondary"
            size="sm"
            loading={previewing}
            onClick={async () => {
              setPreviewing(true);
              try {
                await previewInvoicePdf(detail.id);
              } catch (error) {
                toastApiError(error, t("export.failed"));
              } finally {
                setPreviewing(false);
              }
            }}
          >
            {t("actions.preview")}
          </AppButton>
          <InvoiceExportDropdown invoiceId={detail.id} invoiceNumber={detail.invoice_number} />
          <AppButton
            type="button"
            variant="secondary"
            size="sm"
            loading={sending}
            onClick={async () => {
              setSending(true);
              try {
                await sendInvoice(detail.id);
                toastSuccess(t("send.success"));
              } catch (error) {
                toastApiError(error, t("send.failed"));
              } finally {
                setSending(false);
              }
            }}
          >
            {t("actions.send")}
          </AppButton>
          <EntityDetailEditButton listBack={listBack} fallbackRoute={routes.dashboard.invoices} label={t("edit")} />
        </div>
      )}
      renderSurface={({ detail, dateFmt, retry }) => {
        if (!detail) return null;
        if (activeTab === "timeline") {
          return (
            <div
              role="tabpanel"
              id={`invoice-detail-tab-${activeTab}`}
              aria-labelledby={`invoice-detail-tab-trigger-${activeTab}`}
              className={entityDetailTabPanelClassName}
            >
              <EntityAuditTimeline
                module={AUDIT_TRAIL_MODULES.invoice}
                objectId={detail.id}
                dateFmt={dateFmt}
              />
            </div>
          );
        }
        const clientId = nestedId(detail.client);
        const contactRef = (detail.contact ?? detail.contact_person) as
          | number
          | InvoiceContactRef
          | null
          | undefined;
        const contactId = nestedId(contactRef);
        const body = (bodyTab: "overview" | "lineItems") => (
          <InvoiceDetailBody
            detail={detail}
            clientName={clientId != null ? clientNames[clientId] : undefined}
            contactName={contactId != null ? contactNames[contactId] : undefined}
            dateFmt={dateFmt}
            dueFmt={dueFmt}
            statusLabel={statusLabel(detail.status)}
            activeTab={bodyTab}
            onSaved={retry}
          />
        );
        return (
          <div
            role="tabpanel"
            id={`invoice-detail-tab-${activeTab}`}
            aria-labelledby={`invoice-detail-tab-trigger-${activeTab}`}
            className={entityDetailTabPanelClassName}
          >
            <EntityRelatedListLayout
              scope="invoice"
              overview={body("overview")}
              sections={related.map((s) => ({
                ...s,
                render: () =>
                  s.id === "lineItems" ? (
                    body("lineItems")
                  ) : s.id === "attachments" ? (
                    <InvoiceAttachmentsTab detail={detail} onSaved={retry} />
                  ) : (
                    <EntityNotesTab detailPath={INVOICE_PATHS.detail(detail.id)} />
                  ),
              }))}
            />
          </div>
        );
      }}
    />
  );
}