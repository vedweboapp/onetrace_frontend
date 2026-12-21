"use client";

import * as React from "react";
import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchJob, updateJob, updateJobAttachments } from "@/features/jobs/api/job.api";
import { JOB_PATHS } from "@/features/jobs/api/job.paths";
import { JobDetailBody } from "@/features/jobs/components/job-detail-body";
import { JobMaterialsTab } from "@/features/jobs/components/job-materials-tab";
import { JobDispatchTab } from "@/features/jobs/components/job-dispatch-tab";
import { JobReturnsTab } from "@/features/jobs/components/job-returns-tab";
import { JobFormsTab } from "@/features/jobs/components/job-forms-tab";
import { JobSchedulingTab } from "@/features/jobs/components/job-scheduling-tab";
import { JobUpdateStatusDialog } from "@/features/jobs/components/job-update-status-dialog";
import { JobAttachmentsTab } from "./job-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  JOB_CATEGORY,
  parseJobCategoryParam,
  resolveJobCategory,
  isServiceJobCategory,
} from "@/features/jobs/constants/job-category";
import type { Job } from "@/features/jobs/types/job.types";
import { getJobStatusId } from "@/features/jobs/utils/job-nested-fields.util";
import {
  EntityDetailErrorState,
  EntityDetailLoadingSkeleton,
  EntityDetailScreen,
  EntityRelatedListLayout,
  RelatedListTabsHeader,
  requestRelatedListSection,
  type RelatedListNavItem,
} from "@/shared/components/entity";
import {
  DetailBusinessCard,
  DetailBusinessCardAvatar,
} from "@/shared/components/layout/detail-business-card";
import {
  detailCardRefName,
  detailCardText,
} from "@/shared/components/layout/detail-business-card-fields.util";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { AppButton, type AppTabItem } from "@/shared/ui";
import { EditButton } from "@/shared/ui/dashboard-action-buttons";
import { buildCurrentPageBackHref, buildPathWithStoredBack } from "@/shared/utils/detail-from-list.util";

type Props = {
  jobId: number;
};

type JobDetailTabId =
  | "overview"
  | "scheduling"
  | "materials"
  | "dispatch"
  | "returns"
  | "forms"
  | "attachments"
  | "notes"
  | "timeline";

function isJobDetailTabId(value: string | null): value is JobDetailTabId {
  return (
    value === "overview" ||
    value === "scheduling" ||
    value === "materials" ||
    value === "dispatch" ||
    value === "returns" ||
    value === "forms" ||
    value === "attachments" ||
    value === "notes" ||
    value === "timeline"
  );
}

function isServiceJobDetail(detail: Job | null, jobCategoryParam: string | null): boolean {
  if (isServiceJobCategory(jobCategoryParam)) return true;
  if (detail) return isServiceJobCategory(detail.job_category);
  return false;
}

export function JobDetailScreen({ jobId }: Props) {
  const t = useTranslations("Dashboard.jobs");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabsStorageKey = useTabOrderStorageKey("jobDetail");
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [statusSaving, setStatusSaving] = React.useState(false);
  const [detailForNav, setDetailForNav] = React.useState<Job | null>(null);
  const tabFromUrl = searchParams.get("tab");
  const showFormsTab = isServiceJobDetail(detailForNav, searchParams.get("job_category"));

  const requestedTab: JobDetailTabId =
    isJobDetailTabId(tabFromUrl) && (tabFromUrl !== "forms" || showFormsTab)
      ? tabFromUrl
      : "overview";

  // Scheduling calendar stays a full tab; materials/dispatch/returns/forms/etc. are related lists.
  const detailTabs = React.useMemo<AppTabItem[]>(
    () => [
      { id: "overview", label: t("detail.tabs.overview") },
      { id: "scheduling", label: t("detail.tabs.scheduling") },
      { id: "timeline", label: tAudit("tabTimeline") },
    ],
    [t, tAudit],
  );

  const related = React.useMemo<RelatedListNavItem[]>(() => {
    const items: RelatedListNavItem[] = [
      { id: "materials", label: t("detail.tabs.materials") },
      { id: "dispatch", label: t("detail.tabs.dispatch") },
      { id: "returns", label: t("detail.tabs.returns") },
    ];
    if (showFormsTab) items.push({ id: "forms", label: t("detail.tabs.forms") });
    items.push({ id: "attachments", label: t("detail.tabs.attachments") });
    items.push({ id: "notes", label: tCommon("notesTab.title") });
    return items;
  }, [showFormsTab, t, tCommon]);

  const allowedTabIds = React.useMemo(() => new Set(detailTabs.map((tab) => tab.id)), [detailTabs]);
  const activeTab: JobDetailTabId = allowedTabIds.has(requestedTab) ? requestedTab : "overview";

  /** Legacy `?tab=materials|forms|…` → Overview + scroll to that related section. */
  const handledRelatedTab = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!related.some((r) => r.id === requestedTab)) {
      handledRelatedTab.current = null;
      return;
    }
    if (handledRelatedTab.current === requestedTab) return;
    handledRelatedTab.current = requestedTab;
    requestRelatedListSection(requestedTab);
  }, [related, requestedTab]);

  function handleTabChange(tab: string) {
    if (!isJobDetailTabId(tab)) return;
    const nextParams = new URLSearchParams(searchParams.toString());
    if (tab === "overview") nextParams.delete("tab");
    else nextParams.set("tab", tab);
    const query = nextParams.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  React.useEffect(() => {
    if (requestedTab === activeTab) return;
    handleTabChange(activeTab);
  }, [activeTab, requestedTab]);

  /** Keep header/sidebar job category in sync when opening detail without `?job_category=`. */
  React.useEffect(() => {
    if (!detailForNav) return;
    const resolved = resolveJobCategory(detailForNav);
    const current = parseJobCategoryParam(searchParams.get("job_category"));
    if (current === resolved) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("job_category", resolved);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }, [detailForNav, pathname, router, searchParams]);

  const prevTabRef = React.useRef(activeTab);
  const reloadQuietRef = React.useRef<(() => Promise<void>) | null>(null);

  React.useEffect(() => {
    const prev = prevTabRef.current;
    prevTabRef.current = activeTab;
    if (prev === "scheduling" && activeTab === "overview") {
      void reloadQuietRef.current?.();
    }
  }, [activeTab]);

  const bindReloadQuiet = React.useCallback((fn: () => Promise<void>) => {
    reloadQuietRef.current = fn;
  }, []);

  return (
    <EntityDetailScreen
      entityId={jobId}
      listSection="jobs"
      listRoute={routes.dashboard.jobs}
      loadError={t("detailLoadError")}
      fetch={fetchJob}
      onDetailChange={setDetailForNav}
      getTitle={(detail) => {
        const category = resolveJobCategory(detail);
        const isService = category === JOB_CATEGORY.service;
        const categoryHref = `${routes.dashboard.jobs}?job_category=${encodeURIComponent(category)}`;
        return (
          <EntityPathBreadcrumb
            segments={[
              { label: tNav("jobs"), href: routes.dashboard.jobs },
              {
                label: isService ? tNav("serviceJob") : tNav("projectJob"),
                href: categoryHref,
              },
              { label: detail.job_serial_number ?? String(detail.id) },
            ]}
          />
        );
      }}
      wrapSurface={activeTab !== "scheduling"}
      className={
        activeTab === "scheduling"
          ? "dashboard-list-page flex h-full min-h-0 flex-1 flex-col overflow-hidden pb-0 sm:pb-0"
          : undefined
      }
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      showSummary={activeTab === "overview"}
      summary={(detail) => (
        <DetailBusinessCard
          avatar={<DetailBusinessCardAvatar label={detail.title || detail.job_serial_number || "Job"} />}
          title={detail.title || detail.job_serial_number || `#${detail.id}`}
          fields={[
            {
              key: "serial",
              label: t("fields.title"),
              value: detailCardText(detail.job_serial_number || detail.title),
            },
            {
              key: "status",
              label: t("fields.jobStatus"),
              value: detailCardRefName(detail.job_status, ["name", "label", "title"]),
            },
            {
              key: "client",
              label: t("fields.client"),
              value: detailCardRefName(detail.client),
            },
            {
              key: "project",
              label: t("fields.project"),
              value: detailCardRefName(detail.project),
            },
            {
              key: "site",
              label: t("fields.site"),
              value: detailCardRefName(detail.site, ["site_name", "name"]),
            },
          ]}
        />
      )}
      headerExtension={
        <RelatedListTabsHeader
          sections={related}
          tabs={detailTabs}
          value={activeTab}
          onValueChange={handleTabChange}
          overviewTabId="overview"
          storageKey={tabsStorageKey}
          ariaLabel={t("detail.tabsAria")}
          panelIdPrefix="job-detail-tab"
        />
      }
      actions={({ detail, listBack, retry }) => (
        <JobDetailActions
          detail={detail}
          listBack={listBack}
          statusOpen={statusOpen}
          statusSaving={statusSaving}
          onOpenStatus={() => setStatusOpen(true)}
          onCloseStatus={() => setStatusOpen(false)}
          onStatusSaved={() => {
            setStatusOpen(false);
            retry();
          }}
          setStatusSaving={setStatusSaving}
          t={t}
        />
      )}
      renderSurface={({ detail, loading, error, retry, reloadQuiet, dateFmt }) => (
        <JobDetailTabPanel
          activeTab={activeTab}
          related={related}
          detail={detail}
          loading={loading}
          error={error}
          retry={retry}
          reloadQuiet={reloadQuiet}
          dateFmt={dateFmt}
          bindReloadQuiet={bindReloadQuiet}
          onOpenScheduling={() => handleTabChange("scheduling")}
          t={t}
        />
      )}
    />
  );
}

function JobDetailTabPanel({
  activeTab,
  related,
  detail,
  loading,
  error,
  retry,
  reloadQuiet,
  dateFmt,
  bindReloadQuiet,
  onOpenScheduling,
  t,
}: {
  activeTab: JobDetailTabId;
  related: RelatedListNavItem[];
  detail: Job | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
  reloadQuiet: () => Promise<void>;
  dateFmt: Intl.DateTimeFormat;
  bindReloadQuiet: (fn: () => Promise<void>) => void;
  onOpenScheduling: () => void;
  t: ReturnType<typeof useTranslations<"Dashboard.jobs">>;
}) {
  React.useEffect(() => {
    bindReloadQuiet(reloadQuiet);
  }, [bindReloadQuiet, reloadQuiet]);

  return (
        <div
          role="tabpanel"
          id={`job-detail-tab-${activeTab}`}
          aria-labelledby={`job-detail-tab-trigger-${activeTab}`}
          className={
            activeTab === "scheduling"
              ? "flex min-h-0 flex-1 flex-col overflow-hidden"
              : entityDetailTabPanelClassName
          }
        >
          {loading ? (
            <EntityDetailLoadingSkeleton />
          ) : error ? (
            <EntityDetailErrorState message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "overview" ? (
            <EntityRelatedListLayout
              scope="job"
              overview={
                <JobDetailBody
                  detail={detail}
                  dateFmt={dateFmt}
                  onChecklistsUpdated={retry}
                  onSaved={retry}
                  onOpenScheduling={onOpenScheduling}
                />
              }
              sections={related.map((s) => ({
                ...s,
                render: () => {
                  switch (s.id) {
                    case "materials":
                      return <JobMaterialsTab detail={detail} />;
                    case "dispatch":
                      return <JobDispatchTab detail={detail} />;
                    case "returns":
                      return <JobReturnsTab detail={detail} />;
                    case "forms":
                      return <JobFormsTab detail={detail} />;
                    case "attachments":
                      return <JobAttachmentsTab detail={detail} onSaved={retry} />;
                    case "notes":
                      return <EntityNotesTab detailPath={JOB_PATHS.detail(detail.id)} />;
                    default:
                      return null;
                  }
                },
              }))}
            />
          ) : detail && activeTab === "scheduling" ? (
            <Suspense
              fallback={
                <div className="space-y-2 p-4">
                  <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
                  <div className="h-40 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
                </div>
              }
            >
              <JobSchedulingTab detail={detail} onJobSchedulesChanged={() => void reloadQuiet()} />
            </Suspense>
          ) : detail && activeTab === "timeline" ? (
            <EntityAuditTimeline
              module={AUDIT_TRAIL_MODULES.job}
              objectId={detail.id}
              dateFmt={dateFmt}
            />
          ) : null}
        </div>
  );
}

function JobDetailActions({
  detail,
  statusOpen,
  statusSaving,
  onOpenStatus,
  onCloseStatus,
  onStatusSaved,
  setStatusSaving,
  t,
}: {
  detail: Job;
  listBack: string;
  statusOpen: boolean;
  statusSaving: boolean;
  onOpenStatus: () => void;
  onCloseStatus: () => void;
  onStatusSaved: () => void;
  setStatusSaving: (v: boolean) => void;
  t: ReturnType<typeof useTranslations<"Dashboard.jobs">>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function openEdit() {
    const jobCategory = resolveJobCategory(detail);
    const detailBackHref = buildCurrentPageBackHref(pathname, searchParams);
    const editPath = buildPathWithStoredBack(`${pathname}/edit`, detailBackHref);
    const targetUrl = jobCategory
      ? `${editPath}?job_category=${encodeURIComponent(jobCategory)}`
      : editPath;
    router.push(targetUrl);
  }

  async function handleStatusUpdate(jobStatusId: number) {
    setStatusSaving(true);
    try {
      await updateJob(detail.id, { job_status: jobStatusId });
      toastSuccess(t("statusUpdatedToast"));
      onStatusSaved();
    } catch (error) {
      toastApiError(error, t("statusUpdateError"));
    } finally {
      setStatusSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <AppButton type="button" variant="secondary" size="sm" onClick={onOpenStatus}>
        {t("updateStatus.action")}
      </AppButton>
      <EditButton onClick={openEdit}>{t("detail.editWithIcon")}</EditButton>
      <JobUpdateStatusDialog
        open={statusOpen}
        currentStatusId={getJobStatusId(detail)}
        jobTitle={detail.title}
        saving={statusSaving}
        onClose={onCloseStatus}
        onConfirm={(id) => void handleStatusUpdate(id)}
      />
    </div>
  );
}