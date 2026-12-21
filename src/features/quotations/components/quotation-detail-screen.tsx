"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchClientsPage } from "@/features/clients/api/client.api";
import { fetchContactsPage } from "@/features/contacts/api/contact.api";
import { formatContactOptionLabel } from "@/features/contacts/utils/contact-name.util";
import { JOB_CATEGORY } from "@/features/jobs/constants/job-category";
import type { Job } from "@/features/jobs/types/job.types";
import {
  fetchQuotation,
  createJobFromServiceQuotation,
  updateQuotation,
} from "@/features/quotations/api/quotation.api";
import { QUOTATION_PATHS } from "@/features/quotations/api/quotation.paths";
import {
  parseQuoteCategoryParam,
  QUOTE_CATEGORY,
  resolveQuotationQuoteCategory,
} from "@/features/quotations/constants/quotation-category";
import { QuotationDetailBody } from "@/features/quotations/components/quotation-detail-body";
import { QuotationJobsTab } from "@/features/quotations/components/quotation-jobs-tab";
import { QuotationJobsTableTab } from "@/features/quotations/components/quotation-jobs-table-tab";
import { QuotationAttachmentsTab } from "@/features/quotations/components/quotation-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import { QuotationFormsTab } from "@/features/quotations/components/quotation-forms-tab";
import { QuotationScheduleTab } from "@/features/quotations/components/quotation-schedule-tab";
import { QuotationSendDropdown } from "@/features/quotations/components/quotation-send-dropdown";
import { QuotationSendClientModal } from "@/features/quotations/components/quotation-send-client-modal";
import { QuotationCreateJobModal } from "@/features/quotations/components/quotation-create-job-modal";
import { QuotationVendorQuotationsTab } from "@/features/quotations/components/quotation-vendor-quotations-tab";
import type { QuotationDetail } from "@/features/quotations/types/quotation.types";
import {
  getQuotationCustomerId,
  getQuotationProjectId,
} from "@/features/quotations/utils/quotation-nested-fields.util";
import {
  fetchQuotationSiteRows,
  mergeQuotationSiteOptionRows,
  quotationSiteOptionRowsToRecord,
} from "@/features/quotations/utils/quotation-site-options.util";
import {
  normalizeQuotationStatusValue,
  quotationStatusLabel,
} from "@/features/quotations/utils/quotation-status.util";
import { quotationHasLinkedJob, markServiceQuoteJobCreated, getQuotationLinkedJobId } from "@/features/quotations/utils/quotation-job.util";
import { fetchJobsForQuotation } from "@/features/quotations/utils/quotation-related-jobs.util";
import { fetchProjectsPage } from "@/features/projects/api/project.api";
import { fetchTagsPage } from "@/features/tags/api/tag.api";
import { resolveQuotationSiteDetails } from "@/features/quotations/utils/quotation-site-details.util";
import type { Site } from "@/features/sites/types/site.types";
import {
  fetchUsersForAppRoles,
  userProfilesToSelectOptions,
} from "@/features/users/utils/load-users-by-role.util";
import { useDropdownCatalogEpoch } from "@/shared/catalog/use-dropdown-catalog-epoch";
import { EntityDetailEditButton, EntityDetailScreen } from "@/shared/components/entity";
import {
  DetailBusinessCard,
  DetailBusinessCardAvatar,
} from "@/shared/components/layout/detail-business-card";
import {
  detailCardRefName,
  detailCardText,
} from "@/shared/components/layout/detail-business-card-fields.util";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import {
  detailTabStandaloneFillClassName,
  entityDetailTabPanelClassName,
} from "@/shared/components/layout/detail-tab-layout";
import { routes } from "@/shared/config/routes";
import { getApiErrorDisplayMessage, toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { AppButton, CustomizableAppTabs, DashboardEmptyState, type AppTabItem } from "@/shared/ui";
import type { CheckmarkSelectOption } from "@/shared/ui/checkmark-select";
import { cn } from "@/core/utils/http.util";

type QuotationDetailTabId =
  | "details"
  | "pricing"
  | "vendors"
  | "jobs"
  | "jobsheets"
  | "schedule"
  | "forms"
  | "attachments"
  | "notes"
  | "docs"
  | "approvals"
  | "timeline";

function parseQuotationDetailTab(
  raw: string | null,
  section: string | null = null,
): QuotationDetailTabId {
  if (raw === "pricing" || raw === "scope" || section === "pricing") return "pricing";
  if (raw === "vendors" || raw === "vendor-quotations" || raw === "vendor_quotations") return "vendors";
  if (raw === "jobs") return "jobs";
  if (raw === "jobsheets" || raw === "job-sheets") return "jobsheets";
  if (raw === "schedule" || raw === "scheduling") return "schedule";
  if (raw === "forms" || raw === "form") return "forms";
  if (raw === "attachments" || raw === "attachment") return "attachments";
  if (raw === "notes" || raw === "note") return "notes";
  if (raw === "docs") return "docs";
  if (raw === "approvals") return "approvals";
  if (raw === "timeline") return "timeline";
  return "details";
}

type Props = {
  quotationId: number;
};

export function QuotationDetailScreen({ quotationId }: Props) {
  const t = useTranslations("Dashboard.quotations");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const dueFmt = useDashboardDateFormat({ dateOnly: true });
  const quotationTabsStorageKey = useTabOrderStorageKey("quotationDetail");
  const catalogEpoch = useDropdownCatalogEpoch([
    "users",
    "clients",
    "contacts",
    "sites",
    "projects",
    "tags",
  ]);
 
  const [clientNames, setClientNames] = React.useState<Record<number, string>>({});
  const [projectNames, setProjectNames] = React.useState<Record<number, string>>({});
  const [siteNames, setSiteNames] = React.useState<Record<number, string>>({});
  const [tagNames, setTagNames] = React.useState<Record<number, string>>({});
  const [siteDetails, setSiteDetails] = React.useState<Site[]>([]);
  const [siteDetailsLoading, setSiteDetailsLoading] = React.useState(false);
  const [detailForSite, setDetailForSite] = React.useState<QuotationDetail | null>(null);
  const [contactOptions, setContactOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const [salespersonOptions, setSalespersonOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requestedTab = parseQuotationDetailTab(
    searchParams.get("tab"),
    searchParams.get("section"),
  );

  const [relatedJobs, setRelatedJobs] = React.useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = React.useState(false);
  const [jobsLoadError, setJobsLoadError] = React.useState<string | null>(null);
  const [jobsRefreshNonce, setJobsRefreshNonce] = React.useState(0);
 
  const isProjectQuote = detailForSite
    ? resolveQuotationQuoteCategory(detailForSite) === QUOTE_CATEGORY.project
    : parseQuoteCategoryParam(searchParams.get("quote_category")) === QUOTE_CATEGORY.project;
  const jobCategory = isProjectQuote ? JOB_CATEGORY.project : JOB_CATEGORY.service;

  /** Jobs / Job sheets / Schedule (and project docs+approvals) only after a linked job exists. */
  const hasJobs =
    relatedJobs.length > 0 ||
    (detailForSite != null && quotationHasLinkedJob(detailForSite, quotationId));

  /** Deep-link / form-return to Job|Forms|Schedule — keep until jobs finish loading. */
  const wantsJobRelatedTab =
    requestedTab === "jobs" ||
    requestedTab === "forms" ||
    requestedTab === "schedule" ||
    requestedTab === "jobsheets";
  const jobsResolved = detailForSite != null && !jobsLoading;
  const showJobTabs = hasJobs || (wantsJobRelatedTab && !jobsResolved);

  const detailTabs = React.useMemo<AppTabItem[]>(() => {
    // Details → Scope & pricing → Supplier quotations → Jobs/Schedule/Forms → Attachments → Notes → Timeline
    const tabs: AppTabItem[] = [
      { id: "details", label: t("relatedTabs.details") },
      { id: "pricing", label: t("formTabs.pricing") },
      { id: "vendors", label: t("formTabs.vendorQuotations") },
    ];
    if (showJobTabs) {
      if (isProjectQuote) {
        tabs.push({ id: "jobs", label: t("relatedTabs.jobsPlural") });
        tabs.push({ id: "schedule", label: t("relatedTabs.schedule") });
      } else {
        tabs.push({ id: "jobs", label: t("relatedTabs.jobs") });
        tabs.push({ id: "schedule", label: t("relatedTabs.schedule") });
        tabs.push({ id: "forms", label: t("relatedTabs.forms") });
      }
    }
    tabs.push({ id: "attachments", label: t("relatedTabs.attachments") });
    tabs.push({ id: "notes", label: tCommon("notesTab.title") });
    tabs.push({ id: "timeline", label: tAudit("tabTimeline") });
    return tabs;
  }, [showJobTabs, isProjectQuote, t, tAudit, tCommon]);

  const allowedTabIds = React.useMemo(() => new Set(detailTabs.map((tab) => tab.id)), [detailTabs]);
  const activeTab: QuotationDetailTabId = allowedTabIds.has(requestedTab)
    ? requestedTab
    : wantsJobRelatedTab && !jobsResolved
      ? requestedTab
      : "details";

  function handleTabChange(tab: string) {
    const next = parseQuotationDetailTab(tab);
    const params = new URLSearchParams(searchParams.toString());
    if (next === "details") params.delete("tab");
    else params.set("tab", next);
    // Legacy nested subtab used ?section=pricing — always clear it.
    params.delete("section");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  /** Normalize legacy `?section=pricing` onto top-level `?tab=pricing`. */
  React.useEffect(() => {
    if (searchParams.get("section") !== "pricing") return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "pricing");
    params.delete("section");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  React.useEffect(() => {
    if (requestedTab === activeTab) return;
    // Don't rewrite ?tab=jobs|forms|schedule down to Details while jobs are still loading
    // or while a linked job exists (form submit/back must keep Forms/Job tab).
    if (wantsJobRelatedTab && (!jobsResolved || hasJobs)) return;
    handleTabChange(activeTab);
  }, [activeTab, requestedTab, wantsJobRelatedTab, jobsResolved, hasJobs]);

  /** Keep header/sidebar quote category in sync when opening detail without `?quote_category=`. */
  React.useEffect(() => {
    if (!detailForSite) return;
    const resolved = resolveQuotationQuoteCategory(detailForSite);
    const current = parseQuoteCategoryParam(searchParams.get("quote_category"));
    if (current === resolved) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("quote_category", resolved);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [detailForSite, pathname, router, searchParams]);

  React.useEffect(() => {
    if (!detailForSite) {
      setRelatedJobs([]);
      setJobsLoadError(null);
      setJobsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setJobsLoading(true);
      setJobsLoadError(null);
      try {
        const items = await fetchJobsForQuotation({
          quotationId: detailForSite.id,
          jobCategory,
          linkedJobId: getQuotationLinkedJobId(detailForSite),
        });
        if (!cancelled) setRelatedJobs(items);
      } catch (error) {
        if (!cancelled) {
          setRelatedJobs([]);
          setJobsLoadError(getApiErrorDisplayMessage(error, t("relatedTabs.jobsLoadError")));
        }
      } finally {
        if (!cancelled) setJobsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detailForSite, jobCategory, jobsRefreshNonce, t]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items: clients } = await fetchClientsPage(1, 20, { dropdown: true });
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
  }, [catalogEpoch]);

  React.useEffect(() => {
    let cancelled = false;
    const customerId = detailForSite ? getQuotationCustomerId(detailForSite.customer) : null;
    (async () => {
      try {
        const filters: { is_active?: boolean; client?: number } = { is_active: true };
        if (customerId && customerId > 0) filters.client = customerId;
        const { items: projects } = await fetchProjectsPage(1, 20, { ...filters, dropdown: true });
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of projects) mapped[row.id] = row.name;
          const projectId = detailForSite ? getQuotationProjectId(detailForSite.project) : null;
          if (projectId != null && !mapped[projectId]) {
            const nested =
              detailForSite?.project && typeof detailForSite.project === "object"
                ? detailForSite.project
                : null;
            mapped[projectId] = nested?.name?.trim() || `Project #${projectId}`;
          }
          setProjectNames(mapped);
        }
      } catch {
        if (!cancelled) setProjectNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detailForSite, catalogEpoch]);

  React.useEffect(() => {
    let cancelled = false;
    if (!detailForSite) {
      setSiteNames({});
      return;
    }

    const customerId = getQuotationCustomerId(detailForSite.customer);
    const projectId = getQuotationProjectId(detailForSite.project);
    const isServiceQuotation = resolveQuotationQuoteCategory(detailForSite) === QUOTE_CATEGORY.service;
    const sitesSourceReady = isServiceQuotation
      ? customerId != null && customerId > 0
      : projectId != null && projectId > 0;

    if (!sitesSourceReady) {
      setSiteNames(quotationSiteOptionRowsToRecord(mergeQuotationSiteOptionRows([], detailForSite)));
      return;
    }

    void (async () => {
      try {
        const rows = await fetchQuotationSiteRows({
          isServiceQuotation,
          clientId: customerId,
          projectId,
        });
        if (!cancelled) {
          setSiteNames(
            quotationSiteOptionRowsToRecord(mergeQuotationSiteOptionRows(rows, detailForSite)),
          );
        }
      } catch {
        if (!cancelled) {
          setSiteNames(
            quotationSiteOptionRowsToRecord(mergeQuotationSiteOptionRows([], detailForSite)),
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [detailForSite, catalogEpoch]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const byRole = await fetchUsersForAppRoles(["sales"]);
        if (!cancelled) {
          setSalespersonOptions(userProfilesToSelectOptions(byRole.sales ?? []));
        }
      } catch {
        if (!cancelled) setSalespersonOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogEpoch]);

  React.useEffect(() => {
    const customerId = detailForSite ? getQuotationCustomerId(detailForSite.customer) : null;
    if (!customerId) {
      setContactOptions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchContactsPage(1, 20, { client: customerId, is_active: true, dropdown: true });
        if (!cancelled) {
          setContactOptions(
            items.map((c) => ({
              value: String(c.id),
              label: formatContactOptionLabel(c),
            })),
          );
        }
      } catch {
        if (!cancelled) setContactOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detailForSite, catalogEpoch]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items: tags } = await fetchTagsPage(1, 20, { is_active: true, dropdown: true, customer_tags: true });
        if (!cancelled) {
          const mapped: Record<number, string> = {};
          for (const row of tags) {
            const label = (row.name ?? row.tag_name ?? "").trim();
            if (label) mapped[row.id] = label;
          }
          setTagNames(mapped);
        }
      } catch {
        if (!cancelled) setTagNames({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogEpoch]);

  React.useEffect(() => {
    if (!detailForSite) {
      setSiteDetails([]);
      setSiteDetailsLoading(false);
      return;
    }

    let cancelled = false;
    setSiteDetailsLoading(true);
    setSiteDetails([]);
    void (async () => {
      try {
        const rows = await resolveQuotationSiteDetails(detailForSite);
        if (!cancelled) setSiteDetails(rows);
      } catch {
        if (!cancelled) setSiteDetails([]);
      } finally {
        if (!cancelled) setSiteDetailsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [detailForSite]);


  const fetchDetailWithVendors = React.useCallback(
    (id: number) => {
      const folderParam = searchParams.get("folder_id") ?? searchParams.get("folder");
      return fetchQuotation(id, {
        include: ["vendors"],
        params: folderParam ? { folder_id: folderParam } : undefined,
      });
    },
    [searchParams],
  );

  return (
    <EntityDetailScreen
      entityId={quotationId}
      listSection="quotations"
      listRoute={routes.dashboard.quotations}
      loadError={t("detailLoadError")}
      fetch={fetchDetailWithVendors}
      getTitle={(detail) => {
        const category = resolveQuotationQuoteCategory(detail);
        const isService = category === QUOTE_CATEGORY.service;
        return (
          <EntityPathBreadcrumb
            segments={[
              { label: tNav("quotations"), href: routes.dashboard.quotations },
              {
                label: isService ? tNav("quotationService") : tNav("quotationProject"),
                href: isService
                  ? routes.dashboard.quotationService
                  : routes.dashboard.quotationProject,
              },
              { label: detail.quote_name },
            ]}
          />
        );
      }}
      onDetailChange={setDetailForSite}
      wrapSurface={
        activeTab !== "schedule" || relatedJobs.length === 0
      }
      className={
        activeTab === "schedule" && relatedJobs.length > 0
          ? "dashboard-list-page flex h-full min-h-0 flex-1 flex-col overflow-hidden pb-0 sm:pb-0"
          : undefined
      }
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      showSummary={activeTab === "details"}
      summary={(detail) => (
        <DetailBusinessCard
          avatar={
            <DetailBusinessCardAvatar
              label={detail.quote_name || detail.quotation_serial_number || "Quote"}
            />
          }
          title={detail.quote_name || detail.quotation_serial_number || `#${detail.id}`}
          fields={[
            {
              key: "quote",
              label: t("fields.quoteName"),
              value: detailCardText(detail.quote_name || detail.quotation_serial_number),
            },
            {
              key: "customer",
              label: t("fields.customer"),
              value: detailCardRefName(detail.customer),
            },
            {
              key: "site",
              label: t("fields.site"),
              value: detailCardRefName(detail.site, ["site_name", "name"]),
            },
            {
              key: "project",
              label: t("fields.project"),
              value: detailCardRefName(detail.project),
            },
            {
              key: "status",
              label: t("table.status"),
              value: quotationStatusLabel(detail.status, t),
            },
          ]}
        />
      )}
      headerExtension={
        <CustomizableAppTabs
          tabs={detailTabs}
          value={activeTab}
          onValueChange={handleTabChange}
          storageKey={quotationTabsStorageKey}
          ariaLabel={t("relatedTabs.aria")}
          panelIdPrefix="quotation-detail-tab"
          className="-mx-1 px-1 sm:-mx-0 sm:px-0"
        />
      }
      actions={({ detail, listBack, retry, reloadQuiet }) => (
        <QuotationDetailActions
          quotationId={quotationId}
          detail={detail}
          listBack={listBack}
          onStatusSaved={retry}
          onJobCreated={() => {
            setJobsRefreshNonce((n) => n + 1);
            void reloadQuiet();
            handleTabChange("jobs");
          }}
          t={t}
        />
      )}
    >
      {({ detail, dateFmt, retry }) => {
        if (activeTab === "timeline") {
          return (
            <div
              role="tabpanel"
              id="quotation-detail-tab-timeline"
              aria-labelledby="quotation-detail-tab-trigger-timeline"
              className={entityDetailTabPanelClassName}
            >
              <EntityAuditTimeline
                module={AUDIT_TRAIL_MODULES.quotation}
                objectId={detail.id}
                dateFmt={dateFmt}
              />
            </div>
          );
        }

        if (activeTab === "vendors") {
          return (
            <div
              role="tabpanel"
              id="quotation-detail-tab-vendors"
              aria-labelledby="quotation-detail-tab-trigger-vendors"
              className={entityDetailTabPanelClassName}
            >
              <QuotationVendorQuotationsTab
                quotationId={detail.id}
                quoteName={detail.quote_name}
                detail={detail}
                onGoToPricingTab={() => handleTabChange("pricing")}
                onSent={retry}
              />
            </div>
          );
        }

        if (activeTab === "jobs") {
          return (
            <div
              role="tabpanel"
              id="quotation-detail-tab-jobs"
              aria-labelledby="quotation-detail-tab-trigger-jobs"
              className={entityDetailTabPanelClassName}
            >
              {isProjectQuote ? (
                <QuotationJobsTableTab
                  quotationId={detail.id}
                  jobCategory={jobCategory}
                />
              ) : (
                <QuotationJobsTab
                  jobs={relatedJobs}
                  loading={jobsLoading}
                  loadError={jobsLoadError}
                  jobCategory={jobCategory}
                  onRetry={() => setJobsRefreshNonce((n) => n + 1)}
                  onOpenSchedule={() => handleTabChange("schedule")}
                  onJobUpdated={() => {
                    setJobsRefreshNonce((n) => n + 1);
                    void retry();
                  }}
                />
              )}
            </div>
          );
        }

        if (activeTab === "forms" && !isProjectQuote) {
          return (
            <div
              role="tabpanel"
              id="quotation-detail-tab-forms"
              aria-labelledby="quotation-detail-tab-trigger-forms"
              className={entityDetailTabPanelClassName}
            >
              <QuotationFormsTab
                jobs={relatedJobs}
                loading={jobsLoading}
                loadError={jobsLoadError}
                onRetry={() => setJobsRefreshNonce((n) => n + 1)}
              />
            </div>
          );
        }

        if (activeTab === "schedule") {
          return (
            <div
              role="tabpanel"
              id="quotation-detail-tab-schedule"
              aria-labelledby="quotation-detail-tab-trigger-schedule"
              className={
                relatedJobs.length === 0
                  ? entityDetailTabPanelClassName
                  : "flex min-h-0 flex-1 flex-col overflow-hidden"
              }
            >
              <QuotationScheduleTab jobs={relatedJobs} />
            </div>
          );
        }

        if (activeTab === "attachments") {
          return (
            <div
              role="tabpanel"
              id="quotation-detail-tab-attachments"
              aria-labelledby="quotation-detail-tab-trigger-attachments"
              className={cn(entityDetailTabPanelClassName, "flex min-h-0 w-full flex-col")}
            >
              <QuotationAttachmentsTab
                detail={detail}
                onSaved={async () => {
                  await retry();
                }}
              />
            </div>
          );
        }

        if (activeTab === "notes") {
          return (
            <div
              role="tabpanel"
              id="quotation-detail-tab-notes"
              aria-labelledby="quotation-detail-tab-trigger-notes"
              className={cn(entityDetailTabPanelClassName, "flex min-h-0 w-full flex-col")}
            >
              <EntityNotesTab detailPath={QUOTATION_PATHS.detail(detail.id)} />
            </div>
          );
        }

        if (activeTab === "jobsheets" || activeTab === "docs" || activeTab === "approvals") {
          const wip =
            activeTab === "jobsheets"
              ? isProjectQuote
                ? {
                    iconName: "forms" as const,
                    title: t("relatedTabs.wipJobsheetsPluralTitle"),
                    description: t("relatedTabs.wipJobsheetsPluralDescription"),
                  }
                : {
                    iconName: "forms" as const,
                    title: t("relatedTabs.wipJobsheetsTitle"),
                    description: t("relatedTabs.wipJobsheetsDescription"),
                  }
              : activeTab === "docs"
                ? {
                    iconName: "quotations" as const,
                    title: t("relatedTabs.wipDocsTitle"),
                    description: t("relatedTabs.wipDocsDescription"),
                  }
                : {
                    iconName: "profiles" as const,
                    title: t("relatedTabs.wipApprovalsTitle"),
                    description: t("relatedTabs.wipApprovalsDescription"),
                  };
          return (
            <div
              role="tabpanel"
              id={`quotation-detail-tab-${activeTab}`}
              aria-labelledby={`quotation-detail-tab-trigger-${activeTab}`}
              className={cn(entityDetailTabPanelClassName, detailTabStandaloneFillClassName)}
            >
              <DashboardEmptyState
                fill
                iconName={wip.iconName}
                title={wip.title}
                description={wip.description}
              />
            </div>
          );
        }

        const customerIdForLookup = getQuotationCustomerId(detail.customer);
        const projectIdForLookup = getQuotationProjectId(detail.project);
        const clientOptions = Object.entries(clientNames).map(([id, name]) => ({
          value: id,
          label: name,
        }));
        const projectOptions = Object.entries(projectNames).map(([id, name]) => ({
          value: id,
          label: name,
        }));
        const siteOptions = Object.entries(siteNames).map(([id, name]) => ({
          value: id,
          label: name,
        }));
        const tagOptions = Object.entries(tagNames).map(([id, name]) => ({
          value: id,
          label: name,
        }));
        const bodyPanel = activeTab === "pricing" ? "pricing" : "details";
        return (
          <div
            role="tabpanel"
            id={`quotation-detail-tab-${bodyPanel === "pricing" ? "pricing" : "details"}`}
            aria-labelledby={`quotation-detail-tab-trigger-${bodyPanel === "pricing" ? "pricing" : "details"}`}
            className={entityDetailTabPanelClassName}
          >
            <QuotationDetailBody
              panel={bodyPanel}
              detail={detail}
              customerName={customerIdForLookup != null ? clientNames[customerIdForLookup] : undefined}
              projectName={projectIdForLookup != null ? projectNames[projectIdForLookup] : undefined}
              siteNames={siteNames}
              tagLookup={tagNames}
              siteDetails={siteDetails}
              siteDetailsLoading={siteDetailsLoading}
              dateFmt={dateFmt}
              dueFmt={dueFmt}
              onSaved={retry}
              clientOptions={clientOptions}
              projectOptions={projectOptions}
              siteOptions={siteOptions}
              tagOptions={tagOptions}
              contactOptions={contactOptions}
              salespersonOptions={salespersonOptions}
            />
          </div>
        );
      }}
    </EntityDetailScreen>
  );
}

function QuotationDetailActions({
  quotationId,
  detail,
  listBack,
  onStatusSaved,
  onJobCreated,
  t,
}: {
  quotationId: number;
  detail: QuotationDetail;
  listBack: string;
  onStatusSaved: () => void;
  onJobCreated: () => void;
  t: ReturnType<typeof useTranslations<"Dashboard.quotations">>;
}) {
  const [createJobOpen, setCreateJobOpen] = React.useState(false);
  const [creatingJob, setCreatingJob] = React.useState(false);
  const [jobCreated, setJobCreated] = React.useState(() => quotationHasLinkedJob(detail, quotationId));
  const [previewOpen, setPreviewOpen] = React.useState(false);

  React.useEffect(() => {
    if (quotationHasLinkedJob(detail, quotationId)) {
      setJobCreated(true);
    }
  }, [detail, quotationId]);

  const isServiceQuotation = resolveQuotationQuoteCategory(detail) === QUOTE_CATEGORY.service;
  const isApproved = normalizeQuotationStatusValue(detail.status) === "approved";
  const showCreateJob = isServiceQuotation && isApproved && !jobCreated;

  async function handleCreateJob(selection: { forms: number[]; checklists: number[] }) {
    setCreatingJob(true);
    try {
      const job = await createJobFromServiceQuotation(quotationId, {
        forms: selection.forms,
        checklists: selection.checklists,
      });
      markServiceQuoteJobCreated(quotationId, job.id);
      setJobCreated(true);
      setCreateJobOpen(false);
      toastSuccess(t("detail.createJobToast"));
      onJobCreated();
    } catch (error) {
      toastApiError(error, t("detail.createJobError"));
    } finally {
      setCreatingJob(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {showCreateJob ? (
        <AppButton
          type="button"
          variant="primary"
          size="sm"
          disabled={creatingJob}
          aria-label={t("detail.createJobAria")}
          onClick={() => setCreateJobOpen(true)}
        >
          {t("detail.createJob")}
        </AppButton>
      ) : null}
      <AppButton
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setPreviewOpen(true)}
      >
        Preview Template
      </AppButton>
      <QuotationSendDropdown
        quotationId={quotationId}
        quoteName={detail.quote_name}
        onSent={onStatusSaved}
      />
      <QuotationSendClientModal
        open={previewOpen}
        quotationId={quotationId}
        quoteName={detail.quote_name}
        onClose={() => setPreviewOpen(false)}
      />
      <EntityDetailEditButton
        label={t("edit")}
        listBack={listBack}
        fallbackRoute={routes.dashboard.quotations}
      />
      <QuotationCreateJobModal
        open={createJobOpen}
        quoteName={detail.quote_name}
        saving={creatingJob}
        onClose={() => (!creatingJob ? setCreateJobOpen(false) : undefined)}
        onConfirm={(selection) => void handleCreateJob(selection)}
      />
    </div>
  );
}
