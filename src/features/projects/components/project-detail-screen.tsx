"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { EntityAuditTimeline } from "@/features/audit-trails/components/entity-audit-timeline";
import { AUDIT_TRAIL_MODULES } from "@/features/audit-trails/constants/audit-trail-modules";
import { fetchClient, fetchClientsPage } from "@/features/clients/api/client.api";
import { fetchProjectTypesPage } from "@/features/project-types/api/project-type.api";
import type { ProjectType } from "@/features/project-types/types/project-type.types";
import { createQuotationFromProject, fetchQuotationsPage } from "@/features/quotations/api/quotation.api";
import {
  deleteProject,
  fetchProject,
  fetchProjectJobsHierarchy,
  patchProject,
  updateProject,
  updateProjectAttachments,
} from "@/features/projects/api/project.api";
import { PROJECT_PATHS } from "@/features/projects/api/project.paths";
import {
  DEFAULT_PROJECT_JOBS_SOURCE,
  filterProjectJobsHierarchy,
  flattenFilteredHierarchyToListItems,
} from "@/features/projects/utils/project-jobs-list.util";
import { ProjectDetailBody } from "@/features/projects/components/project-detail-body";
import { ProjectDrawingsTab } from "@/features/projects/components/project-drawings-tab";
import { ProjectFormsTab } from "@/features/projects/components/project-forms-tab";
import { ProjectJobsTab } from "@/features/projects/components/project-jobs-tab";
import { ProjectQuotationsTab } from "@/features/projects/components/project-quotations-tab";
import type { Project } from "@/features/projects/types/project.types";
import { getProjectClientId } from "@/features/projects/utils/project-client-id.util";
import { projectTypesById } from "@/features/projects/utils/project-type-id.util";
import { ProjectAttachmentsTab } from "./project-attachments-tab";
import { EntityNotesTab } from "@/shared/notes/entity-notes-tab";
import {
  EntityDetailDeleteEditActions,
  EntityDetailErrorState,
  EntityDetailLoadingSkeleton,
  EntityDetailScreen,
  EntityDetailTabLoadingState,
  EntityHistoryTab,
} from "@/shared/components/entity";
import {
  DetailBusinessCard,
} from "@/shared/components/layout/detail-business-card";
import {
  detailCardRefName,
  detailCardText,
} from "@/shared/components/layout/detail-business-card-fields.util";
import { entityDetailTabPanelClassName } from "@/shared/components/layout/detail-tab-layout";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { routes } from "@/shared/config/routes";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { buildEntityDetailHrefAfterSave, buildProjectOverviewHref } from "@/shared/utils/detail-from-list.util";
import {
  AppButton,
  CustomizableAppTabs,
  type AppTabItem,
  CheckmarkSelect,
  ConfirmDialog,
} from "@/shared/ui";
import ProjectPinsListTab from "./project-pins-list-tab";
import { fetchProjectStatusesPage } from "@/features/project-status/api/project-status.api";
import { fetchSitesPage } from "@/features/sites/api/site.api";
import type { WorkflowColourStatus } from "@/shared/types/workflow-colour-status.types";
import type { CheckmarkSelectOption } from "@/shared/ui/checkmark-select";
import { cn } from "@/core/utils/http.util";

type Props = {
  projectId: number;
};

export function ProjectDetailScreen({ projectId }: Props) {
  const t = useTranslations("Dashboard.projects");
  const tNav = useTranslations("Dashboard.sidebar");
  const tCommon = useTranslations("Dashboard.common");
  const tAudit = useTranslations("Dashboard.auditTrails");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dateFmt = useDashboardDateFormat();
  const dateOnlyFmt = useDashboardDateFormat({ dateOnly: true });
  const projectTabsStorageKey = useTabOrderStorageKey("projectDetail");

  const [clientName, setClientName] = React.useState<string | null>(null);
  const [clientOptions, setClientOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const [projectTypeById, setProjectTypeById] = React.useState<Record<number, ProjectType>>({});
  const [detailForClient, setDetailForClient] = React.useState<Project | null>(null);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [quoting, setQuoting] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState("details");
  const [togglingActive, setTogglingActive] = React.useState(false);
  /** Data-driven related tabs: Quotes/Location after a quote exists; Jobs after a job exists. */
  const [hasQuotations, setHasQuotations] = React.useState(false);
  const [hasJobs, setHasJobs] = React.useState(false);

  // --- Project Status Dialog ---
  const [statusDialogOpen, setStatusDialogOpen] = React.useState(false);
  const [statusOptions, setStatusOptions] = React.useState<WorkflowColourStatus[]>([]);
  const [siteOptions, setSiteOptions] = React.useState<CheckmarkSelectOption[]>([]);
  const [selectedStatusId, setSelectedStatusId] = React.useState<string>("");
  const [updatingStatus, setUpdatingStatus] = React.useState(false);

  // Load all project statuses once
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchProjectStatusesPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) setStatusOptions(items);
      } catch {
        if (!cancelled) setStatusOptions([]);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchClientsPage(1, 20, { is_active: true, dropdown: true });
        if (!cancelled) {
          setClientOptions(items.map((c) => ({ value: String(c.id), label: c.name })));
        }
      } catch {
        if (!cancelled) setClientOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    const clientId = detailForClient ? getProjectClientId(detailForClient) : null;
    if (!clientId) {
      setSiteOptions([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchSitesPage(1, 20, { client: clientId, dropdown: true });
        if (!cancelled) {
          setSiteOptions(items.map((s) => ({ value: String(s.id), label: s.site_name?.trim() || `#${s.id}` })));
        }
      } catch {
        if (!cancelled) setSiteOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detailForClient]);

  // Sync selected status when dialog opens (pre-select current status)
  React.useEffect(() => {
    if (!statusDialogOpen) return;
    const current = detailForClient?.project_status;
    if (typeof current === "object" && current !== null) {
      setSelectedStatusId(String(current.id));
    } else if (typeof current === "number") {
      setSelectedStatusId(String(current));
    } else {
      setSelectedStatusId("");
    }
  }, [statusDialogOpen, detailForClient]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [quotesRes, hierarchy] = await Promise.all([
          fetchQuotationsPage(1, 1, { project: projectId }),
          fetchProjectJobsHierarchy(projectId, { silent: true }),
        ]);
        if (cancelled) return;
        setHasQuotations((quotesRes.pagination?.total_records ?? quotesRes.items.length) > 0);
        const filtered = filterProjectJobsHierarchy(hierarchy, {
          job_source: DEFAULT_PROJECT_JOBS_SOURCE,
        });
        setHasJobs(flattenFilteredHierarchyToListItems(filtered).length > 0);
      } catch {
        if (!cancelled) {
          setHasQuotations(false);
          setHasJobs(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const detailTabs = React.useMemo<AppTabItem[]>(() => {
    // Always: Overview, Forms (Assign), Take Off (Add), Timeline.
    // Quotes + Location only after at least one quote exists.
    // Jobs only after at least one job exists.
    // Job sheets / Docs / Approvals: no data and no create action → hidden.
    const tabs: AppTabItem[] = [
      { id: "details", label: t("detail.tabs.details") },
      { id: "forms", label: t("detail.tabs.forms") },
      { id: "drawings", label: t("detail.tabs.drawings") },
    ];
    if (hasQuotations) {
      tabs.push({ id: "quotations", label: t("detail.tabs.quotations") });
      tabs.push({ id: "location", label: t("detail.tabs.location") });
    }
    if (hasJobs) {
      tabs.push({ id: "jobs", label: t("detail.tabs.jobs") });
    }
    tabs.push({ id: "attachments", label: t("detail.tabs.attachments") });
    tabs.push({ id: "notes", label: tCommon("notesTab.title") });
    tabs.push({ id: "history", label: tCommon("historyTab.title") });
    tabs.push({ id: "timeline", label: tAudit("tabTimeline") });
    return tabs;
  }, [hasQuotations, hasJobs, t, tAudit, tCommon]);

  const allowedDetailTabIds = React.useMemo(() => new Set(detailTabs.map((x) => x.id)), [detailTabs]);

  React.useEffect(() => {
    const tab = searchParams.get("tab");
    if (!tab || !allowedDetailTabIds.has(tab)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab(tab);
    const p = new URLSearchParams(searchParams.toString());
    p.delete("tab");
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname);
  }, [searchParams, pathname, router, allowedDetailTabIds]);

  React.useEffect(() => {
    if (allowedDetailTabIds.has(activeTab)) return;
    setActiveTab("details");
  }, [activeTab, allowedDetailTabIds]);

  React.useEffect(() => {
    if (!detailForClient) {
      setClientName(null);
      return;
    }
    const cid = getProjectClientId(detailForClient);
    if (!cid) {
      setClientName(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const c = await fetchClient(cid, { silent: true });
        if (!cancelled) setClientName(c.name);
      } catch {
        if (!cancelled) setClientName(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [detailForClient]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { items } = await fetchProjectTypesPage(1, 20, { dropdown: true });
        if (!cancelled) setProjectTypeById(projectTypesById(items));
      } catch {
        if (!cancelled) setProjectTypeById({});
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function confirmDelete(detail: Project) {
    setDeleting(true);
    try {
      await deleteProject(detail.id);
      toastSuccess(t("deletedToast"));
      setDeleteOpen(false);
      router.push(routes.dashboard.projects);
    } catch (error) {
      toastApiError(error, t("deleteError"));
    } finally {
      setDeleting(false);
    }
  }

  async function handleQuoteProject() {
    setQuoting(true);
    try {
      const q = await createQuotationFromProject(projectId);
      toastSuccess(t("detail.quoteFromProjectToast"));
      router.push(
        buildEntityDetailHrefAfterSave(
          routes.dashboard.quotations,
          q.id,
          buildProjectOverviewHref(projectId),
        ),
      );
    } catch (error) {
      toastApiError(error, t("detail.quoteFromProjectError"));
    } finally {
      setQuoting(false);
    }
  }

  return (
    <EntityDetailScreen
      entityId={projectId}
      className="pb-8 sm:pb-10"
      listSection="projects"
      listRoute={routes.dashboard.projects}
      loadError={t("detailLoadError")}
      fetch={fetchProject}
      getTitle={(detail) => (
        <EntityPathBreadcrumb
          segments={[
            { label: tNav("projects"), href: routes.dashboard.projects },
            { label: detail.name },
          ]}
        />
      )}
      onDetailChange={setDetailForClient}
      labels={{
        metaTitle: t("detailMetaTitle"),
        backAria: t("detail.backAria"),
        retry: t("detail.retry"),
      }}
      headerExtension={
        <CustomizableAppTabs
          tabs={detailTabs}
          value={activeTab}
          onValueChange={setActiveTab}
          storageKey={projectTabsStorageKey}
          ariaLabel={t("detail.tabsAria")}
          panelIdPrefix="project-detail-tab"
          className="-mx-1 px-1 sm:-mx-0 sm:px-0"
        />
      }
      actions={({ detail, listBack, retry }) => (
        <div className="flex flex-wrap items-center gap-2">
          {/* Update Status Button */}
          <AppButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setStatusDialogOpen(true)}
          >
            Update Status
          </AppButton>

          {/* Update Status Dialog */}
          {statusDialogOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
              onClick={(e) => { if (e.target === e.currentTarget && !updatingStatus) setStatusDialogOpen(false); }}
            >
              <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl dark:bg-slate-900">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Update Project Status
                </h2>

                {/* Current Status chip */}
                {(() => {
                  const cur = detail.project_status;
                  const statusRef = typeof cur === "object" && cur !== null ? cur : null;
                  const curOption = statusRef
                    ? statusOptions.find((s) => s.id === statusRef.id)
                    : null;
                  const label = curOption?.status_name ?? statusRef?.name ?? null;
                  const bg = curOption?.bg_colour ?? statusRef?.bg_color ?? null;
                  const textClr = curOption?.text_colour ?? statusRef?.text_color ?? null;

                  return label ? (
                    <div className="mt-3 flex items-center gap-2">
                      <span className="text-xs text-slate-500 dark:text-slate-400">Current:</span>
                      <span
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold"
                        style={{ backgroundColor: bg ?? "#E5E7EB", color: textClr ?? "#374151" }}
                      >
                        {label}
                      </span>
                    </div>
                  ) : null;
                })()}

                <div className="mt-4">
                  <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Select New Status
                  </label>
                  <CheckmarkSelect
                    listLabel="Project Status"
                    buttonAriaLabel="Select project status"
                    options={statusOptions.map((s) => ({ value: String(s.id), label: s.status_name }))}
                    value={selectedStatusId}
                    emptyLabel="Select status…"
                    portaled
                    searchable
                    clearable
                    className="w-full"
                    onChange={(v) => setSelectedStatusId(v ?? "")}
                  />
                </div>

                <div className="mt-5 flex justify-end gap-2">
                  <AppButton
                    variant="secondary"
                    size="sm"
                    disabled={updatingStatus}
                    onClick={() => setStatusDialogOpen(false)}
                  >
                    Cancel
                  </AppButton>
                  <AppButton
                    variant="primary"
                    size="sm"
                    loading={updatingStatus}
                    disabled={updatingStatus || !selectedStatusId}
                    onClick={async () => {
                      if (!selectedStatusId) return;
                      setUpdatingStatus(true);
                      try {
                        await updateProject(detail.id, { project_status: Number(selectedStatusId) });
                        toastSuccess("Project status updated");
                        setStatusDialogOpen(false);
                        retry();
                      } catch (error) {
                        toastApiError(error, "Failed to update project status");
                      } finally {
                        setUpdatingStatus(false);
                      }
                    }}
                  >
                    Update Status
                  </AppButton>
                </div>
              </div>
            </div>
          )}

          <AppButton
            type="button"
            variant="secondary"
            size="sm"
            loading={quoting}
            disabled={quoting}
            aria-label={t("detail.quoteToProjectAria")}
            onClick={() => void handleQuoteProject()}
          >
            {t("detail.quoteToProjectShort")}
          </AppButton>
          <EntityDetailDeleteEditActions
            onDelete={() => setDeleteOpen(true)}
            listBack={listBack}
            fallbackRoute={routes.dashboard.projects}
          />
        </div>
      )}
      footer={
        <ConfirmDialog
          open={deleteOpen}
          onClose={() => (!deleting ? setDeleteOpen(false) : undefined)}
          onConfirm={() => {
            if (detailForClient) void confirmDelete(detailForClient);
          }}
          title={t("deleteConfirmTitle")}
          body={t("deleteConfirmBody")}
          highlight={detailForClient?.name}
          confirmLabel={t("confirmDelete")}
          cancelLabel={t("modal.cancel")}
          isBusy={deleting}
        />
      }
      renderSurface={({ detail, loading, error, retry }) => (
        <div
          role="tabpanel"
          id={`project-detail-tab-${activeTab}`}
          aria-labelledby={`project-detail-tab-trigger-${activeTab}`}
          className={
            activeTab === "location"
              ? cn(entityDetailTabPanelClassName, "flex min-h-0 w-full flex-col")
              : entityDetailTabPanelClassName
          }
        >
          {loading && activeTab === "details" ? (
            <EntityDetailLoadingSkeleton fill />
          ) : error && activeTab === "details" ? (
            <EntityDetailErrorState fill message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "details" ? (
            <div>
              <div className="px-0 pb-3 pt-1 sm:pb-4">
                <DetailBusinessCard
                  title={detail.name}
                  fields={[
                    { key: "name", label: t("fields.name"), value: detailCardText(detail.name) },
                    {
                      key: "client",
                      label: t("fields.client"),
                      value: detailCardRefName(detail.client),
                    },
                    {
                      key: "type",
                      label: t("fields.projectType"),
                      value: detailCardRefName(detail.project_type),
                    },
                    {
                      key: "status",
                      label: t("fields.projectStatus"),
                      value: detailCardRefName(detail.project_status, ["name", "label", "title"]),
                    },
                    {
                      key: "dates",
                      label: t("fields.startDate"),
                      value: detailCardText(detail.start_date),
                    },
                  ]}
                />
              </div>
              <ProjectDetailBody
                detail={detail}
                dateFmt={dateFmt}
                dateOnlyFmt={dateOnlyFmt}
                clientName={clientName}
                clientOptions={clientOptions}
                projectTypeById={projectTypeById}
                statusOptions={statusOptions}
                siteOptions={siteOptions}
                onSaved={retry}
              />
            </div>
          ) : loading ? (
            <EntityDetailTabLoadingState />
          ) : error ? (
            <EntityDetailErrorState fill message={error} retryLabel={t("detail.retry")} onRetry={retry} />
          ) : detail && activeTab === "drawings" ? (
            <ProjectDrawingsTab projectId={detail.id} />
          ) : detail && activeTab === "forms" ? (
            <ProjectFormsTab />
          ) : detail && activeTab === "jobs" ? (
            <ProjectJobsTab projectId={detail.id} />
          ) : detail && activeTab === "quotations" ? (
            <ProjectQuotationsTab projectId={detail.id} />
          ) : detail && activeTab === "location" ? (
            <ProjectPinsListTab sites={detail.sites} />
          ) : detail && activeTab === "attachments" ? (
            <ProjectAttachmentsTab detail={detail} onSaved={retry} />
          ) : detail && activeTab === "notes" ? (
            <EntityNotesTab detailPath={PROJECT_PATHS.detail(detail.id)} />
          ) : detail && activeTab === "history" ? (
            <EntityHistoryTab
              scope={{ kind: "project", id: detail.id }}
              categories={["jobs", "quotations"]}
            />
          ) : detail && activeTab === "timeline" ? (
            <EntityAuditTimeline
              module={AUDIT_TRAIL_MODULES.project}
              objectId={detail.id}
              dateFmt={dateFmt}
            />
          ) : null}
        </div>
      )}
    />
  );
}