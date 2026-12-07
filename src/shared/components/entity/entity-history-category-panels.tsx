"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/core/utils/http.util";
import { fetchJobStatusesPage } from "@/features/job-status/api/job-status.api";
import { fetchJobsPage } from "@/features/jobs/api/job.api";
import type { Job } from "@/features/jobs/types/job.types";
import {
  getJobStatusId,
  getJobStatusRow,
  jobClientLabel,
  jobProjectLabel,
  jobSiteLabel,
} from "@/features/jobs/utils/job-nested-fields.util";
import { fetchInvoicesPage } from "@/features/invoices/api/invoice.api";
import { InvoiceStatusBadge } from "@/features/invoices/components/invoice-status-badge";
import type { InvoiceListItem } from "@/features/invoices/types/invoice.types";
import {
  invoiceClientLabel,
  invoiceJobOrProjectLabel,
  invoiceListAmount,
  normalizeInvoiceStatus,
} from "@/features/invoices/utils/invoice-nested-fields.util";
import { formatMoneyDisplay } from "@/features/invoices/utils/invoice-money.util";
import { fetchPurchaseOrdersPage } from "@/features/purchase-orders/api/purchase-order.api";
import { PurchaseOrderStatusBadge } from "@/features/purchase-orders/components/purchase-order-status-badge";
import type { PurchaseOrderListItem } from "@/features/purchase-orders/types/purchase-order.types";
import {
  normalizePurchaseOrderStatus,
  purchaseOrderListAmount,
  purchaseOrderProjectLabel,
  purchaseOrderVendorLabel,
} from "@/features/purchase-orders/utils/purchase-order-nested-fields.util";
import { fetchPurchaseReceivesPage } from "@/features/purchase-receives/api/purchase-receive.api";
import type { PurchaseReceiveListItem } from "@/features/purchase-receives/types/purchase-receive.types";
import {
  normalizePurchaseReceiveStatus,
  purchaseReceivePoLabel,
  purchaseReceiveVendorLabel,
} from "@/features/purchase-receives/utils/purchase-receive-nested-fields.util";
import { fetchQuotationsPage } from "@/features/quotations/api/quotation.api";
import type { QuotationListItem } from "@/features/quotations/types/quotation.types";
import {
  QUOTATION_STATUS_OPTIONS,
  quotationStatusLabel,
} from "@/features/quotations/utils/quotation-status.util";
import {
  quotationCustomerLabel,
  quotationProjectLabel,
  quotationSiteLabel,
} from "@/features/quotations/utils/quotation-nested-fields.util";
import {
  EntityDataTable,
  EntityDetailTabLoadingState,
  entityCol,
  entityNameLinkClassName,
} from "@/shared/components/entity";
import { WorkflowColourStatusChip } from "@/shared/components/workflow-colour-status-chip";
import { DetailTabListShell, DetailTabTableBody } from "@/shared/components/layout/detail-tab-list-shell";
import { routes } from "@/shared/config/routes";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useOrgCurrency } from "@/shared/money/use-org-currency";
import { DataTablePaginationBar, ListPageEmptyStates } from "@/shared/ui";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";
import {
  buildDetailHrefWithListReturn,
  buildEntityDetailTabBackHref,
} from "@/shared/utils/detail-from-list.util";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";
import { listPageSizeSelectOptions } from "@/shared/utils/list-page-size.util";
import { EntityHistoryStatusFilters } from "./entity-history-status-filters";
import type {
  EntityHistoryCategory,
  EntityHistoryScope,
  EntityHistoryStatusOption,
} from "./entity-history-types";

type PanelProps = {
  scope: EntityHistoryScope;
  status: string;
  onStatusChange: (next: string) => void;
  statusOptions: EntityHistoryStatusOption[];
  onStatusOptionsChange: (next: EntityHistoryStatusOption[]) => void;
};

function useHistoryReturnTo() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  return React.useMemo(
    () => buildEntityDetailTabBackHref(pathname, "history", searchParams),
    [pathname, searchParams],
  );
}

function isMeaningfulJobTitle(value: string | null | undefined): string {
  const title = value?.trim() || "";
  if (!title || title === "-" || title === "—" || title === "–") return "";
  return title;
}

function HistoryPanelChrome({
  status,
  onStatusChange,
  statusOptions,
  heading,
  children,
}: {
  status: string;
  onStatusChange: (next: string) => void;
  statusOptions: EntityHistoryStatusOption[];
  heading: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("Dashboard.common.historyTab");
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-2 px-0.5 sm:px-1">
        <EntityHistoryStatusFilters
          options={statusOptions}
          value={status}
          onChange={onStatusChange}
          allLabel={t("allStatuses")}
          ariaLabel={t("statusFiltersAria")}
        />
        <h3 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-base">
          {heading}
        </h3>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EntityHistoryJobsPanel({
  scope,
  status,
  onStatusChange,
  statusOptions,
  onStatusOptionsChange,
}: PanelProps) {
  const t = useTranslations("Dashboard.common.historyTab");
  const tJobs = useTranslations("Dashboard.jobs");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const returnTo = useHistoryReturnTo();
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [items, setItems] = React.useState<Job[]>([]);
  const [pagination, setPagination] = React.useState({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
    next: null as string | null,
    previous: null as string | null,
  });
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items: statuses } = await fetchJobStatusesPage(1, 100);
        if (cancelled) return;
        onStatusOptionsChange(
          statuses.map((s) => ({ value: String(s.id), label: s.status_name })),
        );
      } catch {
        if (!cancelled) onStatusOptionsChange([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [onStatusOptionsChange]);

  React.useEffect(() => {
    setPage(1);
  }, [scope.id, scope.kind, status]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const filters: Parameters<typeof fetchJobsPage>[2] = { view: "list" };
        if (scope.kind === "client") filters.client = scope.id;
        if (scope.kind === "project") filters.project = scope.id;
        if (status) {
          const id = Number.parseInt(status, 10);
          if (Number.isFinite(id)) filters.job_status = id;
        }
        const { items: rows, pagination: p } = await fetchJobsPage(page, pageSize, filters);
        if (!cancelled) {
          setItems(rows);
          setPagination(p);
        }
      } catch {
        if (!cancelled) {
          setLoadError(tJobs("loadError"));
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, status, page, pageSize, tJobs]);

  const columns = React.useMemo(() => {
    const c = entityCol<Job>();
    return [
      c.custom("title", tJobs("table.title"), (row) => {
        const title = isMeaningfulJobTitle(row.title);
        const serial = row.job_serial_number?.trim() || "";
        if (title) {
          return (
            <div className="min-w-0">
              <p className={cn("truncate font-semibold", entityNameLinkClassName)}>{title}</p>
              {serial ? (
                <p className="truncate text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {serial}
                </p>
              ) : null}
            </div>
          );
        }
        if (serial) {
          return (
            <p className={cn("truncate font-semibold tabular-nums", entityNameLinkClassName)}>
              {serial}
            </p>
          );
        }
        return <span className="text-slate-400 dark:text-slate-500">—</span>;
      }),
      c.text("client", tJobs("fields.client"), (r) => jobClientLabel(r.client)),
      c.text("project", tJobs("fields.project"), (r) => jobProjectLabel(r.project)),
      c.text("site", tJobs("fields.site"), (r) => jobSiteLabel(r.site)),
      c.custom("status", tJobs("table.jobStatus"), (r) => (
        <WorkflowColourStatusChip
          row={getJobStatusRow(r)}
          fallbackLabel={getJobStatusId(r) != null ? `#${getJobStatusId(r)}` : "—"}
        />
      )),
    ];
  }, [tJobs]);

  const statusLabel =
    statusOptions.find((o) => o.value === status)?.label || t("allStatuses");
  const heading = status
    ? t("heading.filtered", { status: statusLabel, category: t("categories.jobs") })
    : t("heading.all", { category: t("categories.jobs") });
  const pageRange = getListPageRange(pagination);
  const emptyStateKind =
    loading || loadError || items.length > 0
      ? ("none" as const)
      : status
        ? ("filtered" as const)
        : ("onboarding" as const);

  return (
    <HistoryPanelChrome
      status={status}
      onStatusChange={onStatusChange}
      statusOptions={statusOptions}
      heading={heading}
    >
      <DetailTabListShell
        framed
        loading={loading}
        loadError={loadError}
        isEmpty={items.length === 0}
        loadingFallback={<EntityDetailTabLoadingState />}
        emptyFallback={
          <ListPageEmptyStates
            fill
            emptyStateKind={emptyStateKind}
            onboarding={{
              iconName: "jobs",
              title: t("emptyTitle", { category: t("categories.jobs") }),
              description: t("emptyDescription", { category: t("categories.jobs").toLowerCase() }),
            }}
            onClearFilters={() => onStatusChange("")}
          />
        }
      >
        <DetailTabTableBody scrollable>
          <EntityDataTable
            columns={columns}
            rows={items}
            onRowClick={(row) =>
              router.push(
                buildDetailHrefWithListReturn(`${routes.dashboard.jobs}/${row.id}`, returnTo, row.id),
              )
            }
            fillHeight
          />
          <DataTablePaginationBar
            pagination={pagination}
            summary={tJobs("pageLabel", {
              start: pageRange.start,
              end: pageRange.end,
              total: pagination.total_records,
            })}
            prevLabel={tJobs("prev")}
            nextLabel={tJobs("next")}
            onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
            onNext={() => setPage(pagination.current_page + 1)}
            onPageSelect={setPage}
            pageSizeControl={{
              label: tList("rowsPerPage"),
              listLabel: tList("rowsPerPage"),
              value: pageSize,
              options: pageSizeOptions,
              onChange: (size) => {
                setPageSize(size);
                setPage(1);
              },
              disabled: loading,
            }}
          />
        </DetailTabTableBody>
      </DetailTabListShell>
    </HistoryPanelChrome>
  );
}

export function EntityHistoryQuotationsPanel({
  scope,
  status,
  onStatusChange,
  statusOptions,
  onStatusOptionsChange,
}: PanelProps) {
  const t = useTranslations("Dashboard.common.historyTab");
  const tQuotes = useTranslations("Dashboard.quotations");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const returnTo = useHistoryReturnTo();
  const dateFmt = useDashboardDateFormat({ dateOnly: true });
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [items, setItems] = React.useState<QuotationListItem[]>([]);
  const [pagination, setPagination] = React.useState({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
    next: null as string | null,
    previous: null as string | null,
  });
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  React.useEffect(() => {
    onStatusOptionsChange(
      QUOTATION_STATUS_OPTIONS.map((o) => ({
        value: o.value,
        label: tQuotes(o.labelKey),
      })),
    );
  }, [onStatusOptionsChange, tQuotes]);

  React.useEffect(() => {
    setPage(1);
  }, [scope.id, scope.kind, status]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const filters: Parameters<typeof fetchQuotationsPage>[2] = {};
        if (scope.kind === "client") filters.customer = scope.id;
        if (scope.kind === "site") filters.site = scope.id;
        if (scope.kind === "project") filters.project = scope.id;
        if (scope.kind === "vendor") filters.vendor = scope.id;
        if (status) filters.status = status;
        const { items: rows, pagination: p } = await fetchQuotationsPage(page, pageSize, filters);
        if (!cancelled) {
          setItems(rows);
          setPagination(p);
        }
      } catch {
        if (!cancelled) {
          setLoadError(tQuotes("loadError"));
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, status, page, pageSize, tQuotes]);

  const columns = React.useMemo(() => {
    const c = entityCol<QuotationListItem>();
    return [
      c.primary("quote", tQuotes("table.quote"), (r) => r.quotation_serial_number),
      c.text("name", tQuotes("fields.quoteName"), (r) => r.quote_name?.trim() || "—"),
      c.text("customer", tQuotes("table.customer"), (r) => quotationCustomerLabel(r.customer)),
      c.text("site", tQuotes("table.site"), (r) => quotationSiteLabel(r.site)),
      c.text("project", tQuotes("table.project"), (r) => quotationProjectLabel(r.project)),
      c.text("status", tQuotes("table.status"), (r) => quotationStatusLabel(r.status, tQuotes)),
      c.text("due", tQuotes("table.due"), (r) => formatFlexibleApiDate(r.due_date, dateFmt) || "—"),
    ];
  }, [tQuotes, dateFmt]);

  const statusLabel =
    statusOptions.find((o) => o.value === status)?.label || t("allStatuses");
  const heading = status
    ? t("heading.filtered", { status: statusLabel, category: t("categories.quotations") })
    : t("heading.all", { category: t("categories.quotations") });
  const pageRange = getListPageRange(pagination);
  const emptyStateKind =
    loading || loadError || items.length > 0
      ? ("none" as const)
      : status
        ? ("filtered" as const)
        : ("onboarding" as const);

  return (
    <HistoryPanelChrome
      status={status}
      onStatusChange={onStatusChange}
      statusOptions={statusOptions}
      heading={heading}
    >
      <DetailTabListShell
        framed
        loading={loading}
        loadError={loadError}
        isEmpty={items.length === 0}
        loadingFallback={<EntityDetailTabLoadingState />}
        emptyFallback={
          <ListPageEmptyStates
            fill
            emptyStateKind={emptyStateKind}
            onboarding={{
              iconName: "quotations",
              title: t("emptyTitle", { category: t("categories.quotations") }),
              description: t("emptyDescription", {
                category: t("categories.quotations").toLowerCase(),
              }),
            }}
            onClearFilters={() => onStatusChange("")}
          />
        }
      >
        <DetailTabTableBody scrollable>
          <EntityDataTable
            columns={columns}
            rows={items}
            onRowClick={(row) =>
              router.push(
                buildDetailHrefWithListReturn(
                  `${routes.dashboard.quotations}/${row.id}`,
                  returnTo,
                  row.id,
                ),
              )
            }
            fillHeight
          />
          <DataTablePaginationBar
            pagination={pagination}
            summary={tQuotes("pageLabel", {
              start: pageRange.start,
              end: pageRange.end,
              total: pagination.total_records,
            })}
            prevLabel={tQuotes("prev")}
            nextLabel={tQuotes("next")}
            onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
            onNext={() => setPage(pagination.current_page + 1)}
            onPageSelect={setPage}
            pageSizeControl={{
              label: tList("rowsPerPage"),
              listLabel: tList("rowsPerPage"),
              value: pageSize,
              options: pageSizeOptions,
              onChange: (size) => {
                setPageSize(size);
                setPage(1);
              },
              disabled: loading,
            }}
          />
        </DetailTabTableBody>
      </DetailTabListShell>
    </HistoryPanelChrome>
  );
}

export function EntityHistoryInvoicesPanel({
  scope,
  status,
  onStatusChange,
  statusOptions,
  onStatusOptionsChange,
}: PanelProps) {
  const t = useTranslations("Dashboard.common.historyTab");
  const tInvoices = useTranslations("Dashboard.invoices");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const returnTo = useHistoryReturnTo();
  const dateFmt = useDashboardDateFormat({ dateOnly: true });
  useOrgCurrency();
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [items, setItems] = React.useState<InvoiceListItem[]>([]);
  const [pagination, setPagination] = React.useState({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
    next: null as string | null,
    previous: null as string | null,
  });
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  const statusLabelFor = React.useCallback(
    (code: string | null | undefined) => {
      const norm = normalizeInvoiceStatus(code);
      if (norm === "draft") return tInvoices("status.draft");
      if (norm === "sent") return tInvoices("status.sent");
      if (norm === "paid") return tInvoices("status.paid");
      if (norm === "pending") return tInvoices("status.pending");
      if (norm === "overdue") return tInvoices("status.overdue");
      return code?.trim() || "—";
    },
    [tInvoices],
  );

  React.useEffect(() => {
    onStatusOptionsChange([
      { value: "draft", label: tInvoices("status.draft") },
      { value: "sent", label: tInvoices("status.sent") },
      { value: "paid", label: tInvoices("status.paid") },
      { value: "pending", label: tInvoices("status.pending") },
      { value: "overdue", label: tInvoices("status.overdue") },
    ]);
  }, [onStatusOptionsChange, tInvoices]);

  React.useEffect(() => {
    setPage(1);
  }, [scope.id, scope.kind, status]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const filters: Parameters<typeof fetchInvoicesPage>[2] = {};
        if (scope.kind === "client") filters.client = scope.id;
        if (status) filters.status = status;
        const { items: rows, pagination: p } = await fetchInvoicesPage(page, pageSize, filters);
        if (!cancelled) {
          setItems(rows);
          setPagination(p);
        }
      } catch {
        if (!cancelled) {
          setLoadError(tInvoices("loadError"));
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, status, page, pageSize, tInvoices]);

  const columns = React.useMemo(() => {
    const c = entityCol<InvoiceListItem>();
    return [
      c.primary("number", tInvoices("table.invoiceNumber"), (r) => r.invoice_number),
      c.text("client", tInvoices("table.clientName"), (r) => invoiceClientLabel(r.client)),
      c.text("project", tInvoices("table.projectName"), (r) => invoiceJobOrProjectLabel(r)),
      c.tabular("amount", tInvoices("table.amount"), (r) =>
        formatMoneyDisplay(invoiceListAmount(r)),
      ),
      c.custom("status", tInvoices("table.status"), (r) => (
        <InvoiceStatusBadge status={r.status} label={statusLabelFor(r.status)} />
      )),
      c.text("issue", tInvoices("table.issueDate"), (r) =>
        formatFlexibleApiDate(r.issue_date, dateFmt) || "—",
      ),
    ];
  }, [tInvoices, dateFmt, statusLabelFor]);

  const statusLabel =
    statusOptions.find((o) => o.value === status)?.label || t("allStatuses");
  const heading = status
    ? t("heading.filtered", { status: statusLabel, category: t("categories.invoices") })
    : t("heading.all", { category: t("categories.invoices") });
  const pageRange = getListPageRange(pagination);
  const emptyStateKind =
    loading || loadError || items.length > 0
      ? ("none" as const)
      : status
        ? ("filtered" as const)
        : ("onboarding" as const);

  return (
    <HistoryPanelChrome
      status={status}
      onStatusChange={onStatusChange}
      statusOptions={statusOptions}
      heading={heading}
    >
      <DetailTabListShell
        framed
        loading={loading}
        loadError={loadError}
        isEmpty={items.length === 0}
        loadingFallback={<EntityDetailTabLoadingState />}
        emptyFallback={
          <ListPageEmptyStates
            fill
            emptyStateKind={emptyStateKind}
            onboarding={{
              iconName: "invoices",
              title: t("emptyTitle", { category: t("categories.invoices") }),
              description: t("emptyDescription", {
                category: t("categories.invoices").toLowerCase(),
              }),
            }}
            onClearFilters={() => onStatusChange("")}
          />
        }
      >
        <DetailTabTableBody scrollable>
          <EntityDataTable
            columns={columns}
            rows={items}
            onRowClick={(row) =>
              router.push(
                buildDetailHrefWithListReturn(
                  `${routes.dashboard.invoices}/${row.id}`,
                  returnTo,
                  row.id,
                ),
              )
            }
            fillHeight
          />
          <DataTablePaginationBar
            pagination={pagination}
            summary={tInvoices("pageLabel", {
              start: pageRange.start,
              end: pageRange.end,
              total: pagination.total_records,
            })}
            prevLabel={tInvoices("prev")}
            nextLabel={tInvoices("next")}
            onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
            onNext={() => setPage(pagination.current_page + 1)}
            onPageSelect={setPage}
            pageSizeControl={{
              label: tList("rowsPerPage"),
              listLabel: tList("rowsPerPage"),
              value: pageSize,
              options: pageSizeOptions,
              onChange: (size) => {
                setPageSize(size);
                setPage(1);
              },
              disabled: loading,
            }}
          />
        </DetailTabTableBody>
      </DetailTabListShell>
    </HistoryPanelChrome>
  );
}

export function EntityHistoryPurchaseOrdersPanel({
  scope,
  status,
  onStatusChange,
  statusOptions,
  onStatusOptionsChange,
}: PanelProps) {
  const t = useTranslations("Dashboard.common.historyTab");
  const tPo = useTranslations("Dashboard.purchaseOrders");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const returnTo = useHistoryReturnTo();
  const dateFmt = useDashboardDateFormat({ dateOnly: true });
  useOrgCurrency();
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [items, setItems] = React.useState<PurchaseOrderListItem[]>([]);
  const [pagination, setPagination] = React.useState({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
    next: null as string | null,
    previous: null as string | null,
  });
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  const statusLabelFor = React.useCallback(
    (code: string | null | undefined) => {
      const norm = normalizePurchaseOrderStatus(code);
      if (norm === "draft") return tPo("status.draft");
      if (norm === "sent") return tPo("status.sent");
      if (norm === "approved") return tPo("status.approved");
      if (norm === "received") return tPo("status.received");
      if (norm === "cancelled") return tPo("status.cancelled");
      return code?.trim() || "—";
    },
    [tPo],
  );

  React.useEffect(() => {
    onStatusOptionsChange([
      { value: "draft", label: tPo("status.draft") },
      { value: "sent", label: tPo("status.sent") },
      { value: "approved", label: tPo("status.approved") },
      { value: "received", label: tPo("status.received") },
      { value: "cancelled", label: tPo("status.cancelled") },
    ]);
  }, [onStatusOptionsChange, tPo]);

  React.useEffect(() => {
    setPage(1);
  }, [scope.id, scope.kind, status]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const filters: Parameters<typeof fetchPurchaseOrdersPage>[2] = {};
        if (scope.kind === "vendor") filters.vendor = scope.id;
        if (status) filters.status = status;
        const { items: rows, pagination: p } = await fetchPurchaseOrdersPage(page, pageSize, filters);
        if (!cancelled) {
          setItems(rows);
          setPagination(p);
        }
      } catch {
        if (!cancelled) {
          setLoadError(tPo("loadError"));
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, status, page, pageSize, tPo]);

  const columns = React.useMemo(() => {
    const c = entityCol<PurchaseOrderListItem>();
    return [
      c.primary("number", tPo("table.purchaseOrderNumber"), (r) => r.purchase_order_number),
      c.text("vendor", tPo("table.vendorName"), (r) => purchaseOrderVendorLabel(r.vendor)),
      c.text("project", tPo("table.projectName"), (r) => purchaseOrderProjectLabel(r)),
      c.tabular("amount", tPo("table.amount"), (r) =>
        formatMoneyDisplay(purchaseOrderListAmount(r)),
      ),
      c.custom("status", tPo("table.status"), (r) => (
        <PurchaseOrderStatusBadge status={r.status} label={statusLabelFor(r.status)} />
      )),
      c.text("issue", tPo("table.issueDate"), (r) =>
        formatFlexibleApiDate(r.issue_date, dateFmt) || "—",
      ),
    ];
  }, [tPo, dateFmt, statusLabelFor]);

  const statusLabel =
    statusOptions.find((o) => o.value === status)?.label || t("allStatuses");
  const heading = status
    ? t("heading.filtered", { status: statusLabel, category: t("categories.purchaseOrders") })
    : t("heading.all", { category: t("categories.purchaseOrders") });
  const pageRange = getListPageRange(pagination);
  const emptyStateKind =
    loading || loadError || items.length > 0
      ? ("none" as const)
      : status
        ? ("filtered" as const)
        : ("onboarding" as const);

  return (
    <HistoryPanelChrome
      status={status}
      onStatusChange={onStatusChange}
      statusOptions={statusOptions}
      heading={heading}
    >
      <DetailTabListShell
        framed
        loading={loading}
        loadError={loadError}
        isEmpty={items.length === 0}
        loadingFallback={<EntityDetailTabLoadingState />}
        emptyFallback={
          <ListPageEmptyStates
            fill
            emptyStateKind={emptyStateKind}
            onboarding={{
              iconName: "purchaseOrders",
              title: t("emptyTitle", { category: t("categories.purchaseOrders") }),
              description: t("emptyDescription", {
                category: t("categories.purchaseOrders").toLowerCase(),
              }),
            }}
            onClearFilters={() => onStatusChange("")}
          />
        }
      >
        <DetailTabTableBody scrollable>
          <EntityDataTable
            columns={columns}
            rows={items}
            onRowClick={(row) =>
              router.push(
                buildDetailHrefWithListReturn(
                  `${routes.dashboard.purchaseOrders}/${row.id}`,
                  returnTo,
                  row.id,
                ),
              )
            }
            fillHeight
          />
          <DataTablePaginationBar
            pagination={pagination}
            summary={tPo("pageLabel", {
              start: pageRange.start,
              end: pageRange.end,
              total: pagination.total_records,
            })}
            prevLabel={tPo("prev")}
            nextLabel={tPo("next")}
            onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
            onNext={() => setPage(pagination.current_page + 1)}
            onPageSelect={setPage}
            pageSizeControl={{
              label: tList("rowsPerPage"),
              listLabel: tList("rowsPerPage"),
              value: pageSize,
              options: pageSizeOptions,
              onChange: (size) => {
                setPageSize(size);
                setPage(1);
              },
              disabled: loading,
            }}
          />
        </DetailTabTableBody>
      </DetailTabListShell>
    </HistoryPanelChrome>
  );
}

export function EntityHistoryPurchaseReceivesPanel({
  scope,
  status,
  onStatusChange,
  statusOptions,
  onStatusOptionsChange,
}: PanelProps) {
  const t = useTranslations("Dashboard.common.historyTab");
  const tPr = useTranslations("Dashboard.purchaseReceives");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const returnTo = useHistoryReturnTo();
  const dateFmt = useDashboardDateFormat({ dateOnly: true });
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [items, setItems] = React.useState<PurchaseReceiveListItem[]>([]);
  const [pagination, setPagination] = React.useState({
    total_records: 0,
    total_pages: 1,
    current_page: 1,
    page_size: 20,
    next: null as string | null,
    previous: null as string | null,
  });
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const pageSizeOptions = React.useMemo(() => listPageSizeSelectOptions(), []);

  const statusLabelFor = React.useCallback(
    (code: string | null | undefined) => {
      const norm = normalizePurchaseReceiveStatus(code);
      if (norm === "draft") return tPr("status.draft");
      if (norm === "partial") return tPr("status.partial");
      if (norm === "received") return tPr("status.received");
      if (norm === "cancelled") return tPr("status.cancelled");
      return code?.trim() || "—";
    },
    [tPr],
  );

  React.useEffect(() => {
    onStatusOptionsChange([
      { value: "draft", label: tPr("status.draft") },
      { value: "partial", label: tPr("status.partial") },
      { value: "received", label: tPr("status.received") },
      { value: "cancelled", label: tPr("status.cancelled") },
    ]);
  }, [onStatusOptionsChange, tPr]);

  React.useEffect(() => {
    setPage(1);
  }, [scope.id, scope.kind, status]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const filters: Parameters<typeof fetchPurchaseReceivesPage>[2] = {};
        if (scope.kind === "vendor") filters.vendor = scope.id;
        if (status) filters.status = status;
        const { items: rows, pagination: p } = await fetchPurchaseReceivesPage(
          page,
          pageSize,
          filters,
        );
        if (!cancelled) {
          setItems(rows);
          setPagination(p);
        }
      } catch {
        if (!cancelled) {
          setLoadError(tPr("loadError"));
          setItems([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, status, page, pageSize, tPr]);

  const columns = React.useMemo(() => {
    const c = entityCol<PurchaseReceiveListItem>();
    return [
      c.primary("number", tPr("table.purchaseReceiveNumber"), (r) => r.purchase_receive_number),
      c.text("vendor", tPr("table.vendor"), (r) => purchaseReceiveVendorLabel(r.vendor)),
      c.text("po", tPr("table.purchaseOrder"), (r) => purchaseReceivePoLabel(r)),
      c.text("date", tPr("table.receiveDate"), (r) =>
        formatFlexibleApiDate(r.receive_date, dateFmt) || "—",
      ),
      c.text("status", tPr("table.status"), (r) => statusLabelFor(r.status)),
    ];
  }, [tPr, dateFmt, statusLabelFor]);

  const statusLabel =
    statusOptions.find((o) => o.value === status)?.label || t("allStatuses");
  const heading = status
    ? t("heading.filtered", { status: statusLabel, category: t("categories.purchaseReceives") })
    : t("heading.all", { category: t("categories.purchaseReceives") });
  const pageRange = getListPageRange(pagination);
  const emptyStateKind =
    loading || loadError || items.length > 0
      ? ("none" as const)
      : status
        ? ("filtered" as const)
        : ("onboarding" as const);

  return (
    <HistoryPanelChrome
      status={status}
      onStatusChange={onStatusChange}
      statusOptions={statusOptions}
      heading={heading}
    >
      <DetailTabListShell
        framed
        loading={loading}
        loadError={loadError}
        isEmpty={items.length === 0}
        loadingFallback={<EntityDetailTabLoadingState />}
        emptyFallback={
          <ListPageEmptyStates
            fill
            emptyStateKind={emptyStateKind}
            onboarding={{
              iconName: "purchaseReceives",
              title: t("emptyTitle", { category: t("categories.purchaseReceives") }),
              description: t("emptyDescription", {
                category: t("categories.purchaseReceives").toLowerCase(),
              }),
            }}
            onClearFilters={() => onStatusChange("")}
          />
        }
      >
        <DetailTabTableBody scrollable>
          <EntityDataTable
            columns={columns}
            rows={items}
            onRowClick={(row) =>
              router.push(
                buildDetailHrefWithListReturn(
                  `${routes.dashboard.purchaseReceives}/${row.id}`,
                  returnTo,
                  row.id,
                ),
              )
            }
            fillHeight
          />
          <DataTablePaginationBar
            pagination={pagination}
            summary={tPr("pageLabel", {
              start: pageRange.start,
              end: pageRange.end,
              total: pagination.total_records,
            })}
            prevLabel={tPr("prev")}
            nextLabel={tPr("next")}
            onPrev={() => setPage(Math.max(1, pagination.current_page - 1))}
            onNext={() => setPage(pagination.current_page + 1)}
            onPageSelect={setPage}
            pageSizeControl={{
              label: tList("rowsPerPage"),
              listLabel: tList("rowsPerPage"),
              value: pageSize,
              options: pageSizeOptions,
              onChange: (size) => {
                setPageSize(size);
                setPage(1);
              },
              disabled: loading,
            }}
          />
        </DetailTabTableBody>
      </DetailTabListShell>
    </HistoryPanelChrome>
  );
}

export function renderEntityHistoryCategoryPanel(
  category: EntityHistoryCategory,
  props: PanelProps,
) {
  switch (category) {
    case "jobs":
      return <EntityHistoryJobsPanel {...props} />;
    case "quotations":
      return <EntityHistoryQuotationsPanel {...props} />;
    case "invoices":
      return <EntityHistoryInvoicesPanel {...props} />;
    case "purchaseOrders":
      return <EntityHistoryPurchaseOrdersPanel {...props} />;
    case "purchaseReceives":
      return <EntityHistoryPurchaseReceivesPanel {...props} />;
    default:
      return null;
  }
}
