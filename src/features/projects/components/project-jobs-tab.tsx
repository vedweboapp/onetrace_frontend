"use client";

import * as React from "react";
import { Download, Loader2, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import api from "@/core/api/axios";
import { fetchClientsPage } from "@/features/clients/api/client.api";
import { fetchJobStatusesPage } from "@/features/job-status/api/job-status.api";
import { deleteJob } from "@/features/jobs/api/job.api";
import { getJobAssignedWorkerRows, jobClientLabel } from "@/features/jobs/utils/job-nested-fields.util";
import { fetchProjectJobsHierarchy, fetchProjectsPage } from "@/features/projects/api/project.api";
import { fetchSitesPage } from "@/features/sites/api/site.api";
import type { ProjectJobListItem } from "@/features/projects/types/project-jobs.types";
import {
  collectProjectJobLevelOptions,
  collectProjectJobPlotOptions,
  DEFAULT_PROJECT_JOBS_SOURCE,
  filterProjectJobsHierarchy,
  flattenFilteredHierarchyToListItems,
  type ProjectJobsSourceFilter,
} from "@/features/projects/utils/project-jobs-list.util";
import { loadTechnicianOptions } from "@/features/jobs/utils/load-technician-options.util";
import { useDropdownCatalogEpoch } from "@/shared/catalog/use-dropdown-catalog-epoch";
import {
  EntityDataTable,
  EntityLabelOverflowGroup,
  entityCol,
  entityNameLinkClassName,
} from "@/shared/components/entity";
import { WorkflowColourStatusChip } from "@/shared/components/workflow-colour-status-chip";
import { JOB_CATEGORY } from "@/features/jobs/constants/job-category";
import { routes } from "@/shared/config/routes";
import { resolveBackendOrigin } from "@/core/config/api-url.util";
import { getApiErrorDisplayMessage, toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useListRowHighlight } from "@/shared/hooks/use-list-row-highlight";
import type { ListEmptyStateKind } from "@/shared/hooks/use-list-active-inactive-empty";
import {
  detailTabBodyClassName,
  detailTabFilterBarClassName,
  detailTabScrollFrameClassName,
  detailTabScrollTableBodyClassName,
  detailTabStandaloneFillClassName,
  detailTabSectionClassName,
  detailTabTitleClassName,
} from "@/shared/components/layout/detail-tab-layout";
import { cn } from "@/core/utils/http.util";
import {
  buildJobMassUpdateFields,
  MassActionBar,
  massSelectionColumn,
  useEntityListMassActions,
} from "@/shared/mass-actions";
import { triggerBlobDownload } from "@/shared/mass-actions/mass-action.util";
import {
  CheckmarkSelect,
  ConfirmDialog,
  AppModal,
  DashboardLoadErrorState,
  DataTableRowActionsMenu,
  ListPageEmptyStates,
  SurfaceShell,
  DataTablePaginationBar,
  DataTable,
  DataTableHead,
  DataTableBody,
  DataTableRow,
  DataTableTd,
  DataTableTh,
  DataTableScroll,
} from "@/shared/ui";
import {
  buildDetailHrefWithListReturn,
  buildPathWithStoredBack,
  buildProjectJobsTabHref,
  mergeUrlQueryParam,
} from "@/shared/utils/detail-from-list.util";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";

async function downloadPdfFromUrl(pdfUrl: string, fallbackFilename: string) {
  let filename = fallbackFilename;
  try {
    const urlObj = new URL(pdfUrl, typeof window !== "undefined" ? window.location.href : undefined);
    const pathnameParts = urlObj.pathname.split("/").filter(Boolean);
    const lastPart = pathnameParts[pathnameParts.length - 1];
    if (lastPart && lastPart.toLowerCase().endsWith(".pdf")) {
      filename = decodeURIComponent(lastPart);
    }
  } catch {
    // keep fallbackFilename
  }

  const candidateUrls: string[] = [];
  try {
    const parsed = new URL(pdfUrl, typeof window !== "undefined" ? window.location.href : undefined);
    if (parsed.pathname.startsWith("/backend/media/") || parsed.pathname.startsWith("/media/")) {
      candidateUrls.push(`${parsed.pathname}${parsed.search}`);
    }
  } catch {
    // ignore
  }
  candidateUrls.push(pdfUrl);

  for (const url of candidateUrls) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const blob = await res.blob();
        triggerBlobDownload(blob, filename);
        return;
      }
    } catch {
      // try next candidate
    }
  }

  try {
    const link = document.createElement("a");
    link.href = pdfUrl;
    link.download = filename;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } catch {
    window.open(pdfUrl, "_blank");
  }
}

function createHtmlPreviewDocument(html: string) {
  const baseTag = `<base href="${resolveBackendOrigin()}/" target="_blank" />`;
  const previewStyles = `<style>
    *, *::before, *::after { box-sizing: border-box; }
    html {
      margin: 0;
      padding: 0;
      background-color: #f8fafc;
      overflow: auto;
    }
    body {
      margin: 0;
      padding: 20px;
      background-color: #f8fafc;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 20px;
      min-height: 100%;
      overflow: auto;
    }
    .template-page-content {
      background-color: #ffffff;
      box-shadow: 0 4px 14px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.04);
    }
    table.borderless-table, table[data-borderless="true"],
    table:has(td.borderless-cell), table:has(td[data-borderless="true"]),
    table:has(td[colwidth]), table:has(th[colwidth]) {
      width: 100% !important;
      border-collapse: collapse !important;
      border: none !important;
      table-layout: fixed !important;
    }
    table.borderless-table td, table.borderless-table th,
    table[data-borderless="true"] td, table[data-borderless="true"] th,
    td.borderless-cell, td[data-borderless="true"] {
      border: none !important;
      outline: none !important;
      padding: 4px 10px !important;
      vertical-align: middle !important;
      box-sizing: border-box !important;
      width: auto !important;
    }
  </style>`;
  const doctype = html.match(/^\s*<!doctype[^>]*>/i)?.[0] ?? "<!DOCTYPE html>";
  const content = html.replace(/^\s*<!doctype[^>]*>/i, "");

  if (/<html(?:\s|>)/i.test(content)) {
    if (/<head(?:\s|>)/i.test(content)) {
      return content.replace(/<head(?:\s[^>]*)?>/i, (headTag) => `${headTag}${baseTag}${previewStyles}`);
    }
    return content.replace(/<html([^>]*)>/i, (htmlTag) => `${htmlTag}<head>${baseTag}${previewStyles}</head>`);
  }

  return `${doctype}<html><head><meta charset="utf-8" />${baseTag}${previewStyles}</head><body>${content}</body></html>`;
}

type Props = {
  projectId: number;
};

export function ProjectJobsTab({ projectId }: Props) {
  const catalogEpoch = useDropdownCatalogEpoch(["users", "clients", "projects", "sites", "jobStatuses"]);
  const t = useTranslations("Dashboard.projects.jobsTab");
  const tJobs = useTranslations("Dashboard.jobs");
  const tList = useTranslations("Dashboard.list");
  const router = useRouter();
  const pathname = usePathname();
  const { highlightClassName } = useListRowHighlight();
  const dateFmt = useDashboardDateFormat();

  const listBack = React.useMemo(() => buildProjectJobsTabHref(pathname), [pathname]);

  const openJobDetail = React.useCallback(
    (id: number) => {
      const detailPath = mergeUrlQueryParam(
        `${routes.dashboard.jobs}/${id}`,
        "job_category",
        JOB_CATEGORY.project,
      );
      router.push(buildDetailHrefWithListReturn(detailPath, listBack, id));
    },
    [listBack, router],
  );

  const openEdit = React.useCallback(
    (job: ProjectJobListItem) => {
      router.push(
        buildPathWithStoredBack(
          mergeUrlQueryParam(`${routes.dashboard.jobs}/${job.id}/edit`, "job_category", JOB_CATEGORY.project),
          listBack,
        ),
      );
    },
    [listBack, router],
  );

  const [jobStatusFilter, setJobStatusFilter] = React.useState<number | undefined>();
  // const [jobSourceFilter, setJobSourceFilter] = React.useState<ProjectJobsSourceFilter>(DEFAULT_PROJECT_JOBS_SOURCE);
  const [levelFilter, setLevelFilter] = React.useState<number | undefined>();
  const [plotFilter, setPlotFilter] = React.useState<number | undefined>();

  const [hierarchy, setHierarchy] = React.useState<Awaited<ReturnType<typeof fetchProjectJobsHierarchy>> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = React.useState(0);

  const [jobStatusOptions, setJobStatusOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [massClientOptions, setMassClientOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [massProjectOptions, setMassProjectOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [massSiteOptions, setMassSiteOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [workerOptions, setWorkerOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [statusById, setStatusById] = React.useState<
    Record<number, { status_name: string; bg_colour: string; text_colour: string }>
  >({});

  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deletingJob, setDeletingJob] = React.useState<ProjectJobListItem | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [fetchMassOptions, setFetchMassOptions] = React.useState(false);
  const [exportingPdf, setExportingPdf] = React.useState(false);
  const [exportHtml, setExportHtml] = React.useState<string | null>(null);
  const [exportPreviewOpen, setExportPreviewOpen] = React.useState(false);
  const exportPreviewDocument = React.useMemo(
    () => (exportHtml ? createHtmlPreviewDocument(exportHtml) : ""),
    [exportHtml],
  );

  const handleExportForms = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const response = await api.post<{
        success?: boolean;
        message?: string;
        mode?: string;
        task_id?: string;
        status?: string;
        total_doors?: number;
        data?: {
          pdf_url?: string;
          url?: string;
          html?: string;
          html_string?: string;
          rendered_html?: string;
          template_html?: string;
          preview_html?: string;
          mode?: string;
          task_id?: string;
          status?: string;
          [key: string]: unknown;
        };
        html?: string;
        html_string?: string;
        rendered_html?: string;
      }>(
        "door-survey/export-pdf/",
        {
          project_id: projectId,
        },
        {
          params: { project_id: projectId, include: "html" },
        },
      );

      const respData = response?.data;
      if (respData && respData.success === false) {
        throw new Error(respData.message || "Failed to export forms");
      }

      const htmlContent =
        respData?.data?.html ||
        respData?.data?.html_string ||
        respData?.data?.rendered_html ||
        respData?.data?.template_html ||
        respData?.data?.preview_html ||
        respData?.html ||
        respData?.html_string ||
        respData?.rendered_html;

      if (htmlContent?.trim()) {
        setExportHtml(htmlContent);
        setExportPreviewOpen(true);
        toastSuccess(respData?.message || "Forms exported successfully");
        return;
      }

      // 1. Direct synchronous URL in response (legacy or small exports)
      let pdfUrl =
        respData?.data?.pdf_url ||
        respData?.data?.url ||
        (respData as any)?.pdf_url ||
        (respData as any)?.url;

      // 2. Asynchronous task flow: mode === 'async' or task_id present
      const taskId =
        respData?.task_id ||
        respData?.data?.task_id ||
        (respData as any)?.taskId;

      if (!pdfUrl && taskId) {
        // Poll export-status endpoint until status is COMPLETED or SUCCESS
        const pollInterval = 2500;
        const maxAttempts = 120; // 5 minutes max
        let attempts = 0;

        while (!pdfUrl && attempts < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, pollInterval));
          attempts += 1;

          try {
            const statusRes = await api.get<{
              success?: boolean;
              status?: string;
              progress?: number;
              pdf_url?: string;
              url?: string;
              message?: string;
              result?: {
                status?: string;
                total_doors?: number;
                pdf_url?: string;
                url?: string;
                file_url?: string;
                [key: string]: unknown;
              };
              data?: {
                status?: string;
                pdf_url?: string;
                url?: string;
                file_url?: string;
                result?: {
                  pdf_url?: string;
                  url?: string;
                  [key: string]: unknown;
                };
                [key: string]: unknown;
              };
            }>(`door-survey/export-status/${taskId}/`);

            const statusData = statusRes?.data;
            const currentStatus = (
              statusData?.status ||
              statusData?.result?.status ||
              statusData?.data?.status ||
              ""
            ).toUpperCase();

            pdfUrl =
              statusData?.result?.pdf_url ||
              statusData?.result?.url ||
              statusData?.result?.file_url ||
              statusData?.pdf_url ||
              statusData?.url ||
              statusData?.data?.result?.pdf_url ||
              statusData?.data?.result?.url ||
              statusData?.data?.pdf_url ||
              statusData?.data?.url ||
              statusData?.data?.file_url;

            if (currentStatus === "FAILED" || currentStatus === "ERROR") {
              throw new Error(
                statusData?.message || "PDF export processing failed on the server",
              );
            }

            if (pdfUrl || currentStatus === "COMPLETED" || currentStatus === "SUCCESS") {
              break;
            }
          } catch (pollErr: any) {
            // If the status endpoint reported an explicit error, propagate it
            if (
              pollErr?.message &&
              pollErr.message.includes("processing failed")
            ) {
              throw pollErr;
            }
            // Otherwise, continue polling until timeout
          }
        }
      }

      if (!pdfUrl) {
        throw new Error(respData?.message || "PDF URL not found in server response");
      }

      const fallbackName = `project_${projectId}_forms.pdf`;
      await downloadPdfFromUrl(pdfUrl, fallbackName);
      toastSuccess(respData?.message || "Forms exported successfully");
    } catch (err) {
      toastApiError(err, "Failed to export forms");
    } finally {
      setExportingPdf(false);
    }
  };

  const listFilters = React.useMemo(
    () => ({
      job_status: jobStatusFilter,
      // job_source: jobSourceFilter,
      level_id: levelFilter,
      plot_id: plotFilter,
    }),
    [jobStatusFilter, levelFilter, plotFilter],
  );

  const filteredHierarchy = React.useMemo(
    () => (hierarchy ? filterProjectJobsHierarchy(hierarchy, listFilters) : { levels: [], manual_jobs: [] }),
    [hierarchy, listFilters],
  );

  const tableRows = React.useMemo(
    () => flattenFilteredHierarchyToListItems(filteredHierarchy),
    [filteredHierarchy],
  );

  // Pagination state (client-side paging over filtered rows)
  const [page, setPage] = React.useState(0);
  const [rowsPerPage, setRowsPerPage] = React.useState(10);
  const totalPages = Math.max(1, Math.ceil(tableRows.length / rowsPerPage));
  const paginatedRows = React.useMemo(() => {
    const start = page * rowsPerPage;
    return tableRows.slice(start, start + rowsPerPage);
  }, [tableRows, page, rowsPerPage]);

  const levelOptions = React.useMemo(() => (hierarchy ? collectProjectJobLevelOptions(hierarchy) : []), [hierarchy]);
  const plotOptions = React.useMemo(
    () => (hierarchy ? collectProjectJobPlotOptions(hierarchy, levelFilter) : []),
    [hierarchy, levelFilter],
  );

  // const jobSourceOptions = React.useMemo(
  //   () => [
  //     { value: DEFAULT_PROJECT_JOBS_SOURCE, label: t("filterAllSources") },
  //     { value: "quotation", label: t("filterQuotationSource") },
  //     { value: "manual", label: t("filterManualSource") },
  //   ],
  //   [t],
  // );

  const workerLabelById = React.useMemo(() => {
    const map: Record<number, string> = {};
    for (const option of workerOptions) {
      const id = Number.parseInt(option.value, 10);
      if (Number.isFinite(id)) map[id] = option.label;
    }
    return map;
  }, [workerOptions]);

  const massUpdateFields = React.useMemo(
    () =>
      buildJobMassUpdateFields(
        {
          jobStatusOptions,
          clientOptions: massClientOptions,
          projectOptions: massProjectOptions,
          siteOptions: massSiteOptions,
          formOptions: [],
        },
        {
          title: tJobs("fields.title"),
          description: tJobs("fields.description"),
          client: tJobs("fields.client"),
          project: tJobs("fields.project"),
          site: tJobs("fields.site"),
          forms: tJobs("fields.forms"),
          jobStatus: tJobs("fields.jobStatus"),
          startDate: tJobs("fields.startDate"),
        },
        { includeForms: false },
      ),
    [jobStatusOptions, massClientOptions, massProjectOptions, massSiteOptions, tJobs],
  );

  const mass = useEntityListMassActions({
    resource: "jobs",
    pageItems: tableRows,
    resetDeps: [jobStatusFilter, levelFilter, plotFilter],
    updateFields: massUpdateFields,
    onApplied: () => setRefreshNonce((n) => n + 1),
  });

  const massSel = React.useMemo(() => massSelectionColumn(mass, tableRows.length), [mass, tableRows.length]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [workers, statuses] = await Promise.all([
          loadTechnicianOptions(),
          fetchJobStatusesPage(1, 20, { dropdown: true }),
        ]);
        if (cancelled) return;

        setWorkerOptions(workers);
        setJobStatusOptions(statuses.items.map((status) => ({ value: String(status.id), label: status.status_name })));

        const byId: Record<number, { status_name: string; bg_colour: string; text_colour: string }> = {};
        for (const status of statuses.items) {
          byId[status.id] = {
            status_name: status.status_name,
            bg_colour: status.bg_colour,
            text_colour: status.text_colour,
          };
        }
        setStatusById(byId);
      } catch {
        if (!cancelled) {
          setWorkerOptions([]);
          setJobStatusOptions([]);
          setStatusById({});
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogEpoch]);

  React.useEffect(() => {
    if (!fetchMassOptions) return;
    let cancelled = false;
    (async () => {
      try {
        const [clients, projects, sites] = await Promise.all([
          fetchClientsPage(1, 20, { is_active: true, dropdown: true }, { silent: true }),
          fetchProjectsPage(1, 20, { is_active: true, dropdown: true }),
          fetchSitesPage(1, 20, { dropdown: true }),
        ]);
        if (cancelled) return;

        setMassClientOptions(clients.items.map((client) => ({ value: String(client.id), label: client.name })));
        setMassProjectOptions(projects.items.map((project) => ({ value: String(project.id), label: project.name })));
        setMassSiteOptions(sites.items.map((site) => ({ value: String(site.id), label: site.site_name })));
      } catch {
        if (!cancelled) {
          setMassClientOptions([]);
          setMassProjectOptions([]);
          setMassSiteOptions([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchMassOptions, catalogEpoch]);

  React.useEffect(() => {
    if (mass.selectedCount > 0) setFetchMassOptions(true);
  }, [mass.selectedCount]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const data = await fetchProjectJobsHierarchy(projectId, { silent: true });
        if (!cancelled) setHierarchy(data);
      } catch (error) {
        if (!cancelled) {
          setLoadError(getApiErrorDisplayMessage(error, t("loadError")));
          setHierarchy(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, refreshNonce, t]);

  const statusChipForJob = React.useCallback(
    (job: ProjectJobListItem) => {
      const status = job.status;
      if (!status) return <span className="text-sm text-slate-500">—</span>;
      const cached = statusById[status.id];
      if (cached) return <WorkflowColourStatusChip row={cached} />;
      if (status.name?.trim()) {
        return <span className="text-sm capitalize text-slate-600 dark:text-slate-400">{status.name}</span>;
      }
      return <span className="text-sm text-slate-500">—</span>;
    },
    [statusById],
  );

  const locationLabelForJob = React.useCallback(
    (job: ProjectJobListItem) => {
      if (job.level_name && job.plot_name) return `${job.level_name} / ${job.plot_name}`;
      if (job.level_name) return job.level_name;
      if (job.plot_name) return job.plot_name;
      return t("manualJobLocation");
    },
    [t],
  );

  const tableColumns = React.useMemo(() => {
    const c = entityCol<ProjectJobListItem>();
    return [
      massSel.tableColumn,
      // c.tabular("serial", tJobs("table.serialNo"), (row) =>
      //   row.job_serial_number?.trim() ? row.job_serial_number : `#${row.id}`,
      // ),
      c.custom("title", tJobs("table.title"), (row) => {
        const title = row.title?.trim() || "";
        const serial = row.job_serial_number?.trim() || "";
        const meaningful =
          title && title !== "-" && title !== "—" && title !== "–" ? title : "";
        if (meaningful) {
          return (
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className={cn("truncate font-semibold", entityNameLinkClassName)}>{meaningful}</span>
              {serial ? (
                <span className="truncate text-xs font-medium tabular-nums text-slate-500 dark:text-slate-400">
                  {serial}
                </span>
              ) : null}
            </span>
          );
        }
        if (serial) {
          return (
            <span className={cn("truncate font-semibold tabular-nums", entityNameLinkClassName)}>
              {serial}
            </span>
          );
        }
        return <span className="text-slate-400 dark:text-slate-500">—</span>;
      }),
      c.truncate("location", t("table.location"), (row) => locationLabelForJob(row), {
        title: (row) => locationLabelForJob(row),
        responsive: "md",
      }),
      c.custom("worker", tJobs("table.assignedWorker"), (row) => {
        const workers = getJobAssignedWorkerRows(row, workerLabelById);
        return (
          <EntityLabelOverflowGroup
            items={workers.map((worker) => ({
              id: worker.id,
              label: worker.label,
              href: `${routes.dashboard.settingsUsers}/${worker.id}`,
            }))}
          />
        );
      }),
      
      c.custom("jobStatus", tJobs("table.jobStatus"), (row) => statusChipForJob(row)),
      c.tabular("start", tJobs("table.start"), (row) => formatFlexibleApiDate(row.start_date, dateFmt), {
        responsive: "lg",
      }),
      c.tabular("end", tJobs("table.end"), (row) => formatFlexibleApiDate(row.completed_at ?? "", dateFmt), {
        responsive: "lg",
      }),
      c.truncate(
        "client",
        tJobs("fields.client"),
        (row) => jobClientLabel(row.client),
        {
          title: (row) => jobClientLabel(row.client),
          responsive: "sm",
        },
      ),
      // c.actions("actions", tJobs("table.actions"), (row) => (
      //   <DataTableRowActionsMenu
      //     menuAriaLabel={tList("openRowActions")}
      //     items={[
      //       { id: "edit", label: tJobs("edit"), icon: Pencil, onSelect: () => openEdit(row) },
      //       {
      //         id: "delete",
      //         label: tJobs("delete"),
      //         icon: Trash2,
      //         tone: "danger",
      //         onSelect: () => {
      //           setDeletingJob(row);
      //           setDeleteOpen(true);
      //         },
      //       },
      //     ]}
      //   />
      // )),
    ];
  }, [dateFmt, locationLabelForJob, massSel.tableColumn, openEdit, statusChipForJob, t, tJobs, tList, workerLabelById]);

  const hasActiveFilters =
    jobStatusFilter != null ||
    // jobSourceFilter !== DEFAULT_PROJECT_JOBS_SOURCE ||
    levelFilter != null ||
    plotFilter != null;

  // Reset page when filters change
  React.useEffect(() => {
    setPage(0);
  }, [jobStatusFilter, levelFilter, plotFilter]);

  // Ensure current page is within totalPages when rowsPerPage or total changes
  React.useEffect(() => {
    if (page > Math.max(0, totalPages - 1)) setPage(Math.max(0, totalPages - 1));
  }, [totalPages, page]);

  const emptyStateKind: ListEmptyStateKind = React.useMemo(() => {
    if (loading || loadError || tableRows.length > 0) return "none";
    if (hasActiveFilters) return "filtered";
    return "onboarding";
  }, [loading, loadError, tableRows.length, hasActiveFilters]);

  function clearFilters() {
    setJobStatusFilter(undefined);
    // setJobSourceFilter(DEFAULT_PROJECT_JOBS_SOURCE);
    setLevelFilter(undefined);
    setPlotFilter(undefined);
  }

  async function confirmDelete() {
    if (!deletingJob) return;
    setDeleting(true);
    try {
      await deleteJob(deletingJob.id);
      toastSuccess(tJobs("deletedToast"));
      setDeleteOpen(false);
      setDeletingJob(null);
      setRefreshNonce((n) => n + 1);
    } catch (error) {
      toastApiError(error, tJobs("deleteError"));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className={detailTabSectionClassName}>
      <div className={detailTabTitleClassName}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">{t("title")}</h2>
            <p className="mt-0.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{t("subtitle")}</p>
          </div>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={() => void handleExportForms()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Export all forms as PDF"
          >
            {exportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{exportingPdf ? "Exporting..." : "Export Forms"}</span>
          </button>
        </div>
      </div>

      <div className={detailTabFilterBarClassName}>
        <CheckmarkSelect
          listLabel={tJobs("filterJobStatus")}
          buttonAriaLabel={tJobs("filterJobStatus")}
          options={jobStatusOptions}
          value={jobStatusFilter != null ? String(jobStatusFilter) : ""}
          emptyLabel={tJobs("filterAllStatuses")}
          portaled
          searchable
          clearable
          className="w-full min-w-0 sm:w-44"
          onChange={(v) => setJobStatusFilter(v ? Number.parseInt(v, 10) : undefined)}
        />
        {/* <CheckmarkSelect
          listLabel={t("filterJobSource")}
          buttonAriaLabel={t("filterJobSource")}
          options={jobSourceOptions}
          value={jobSourceFilter}
          portaled
          className="w-full min-w-0 sm:w-44"
          onChange={(v) => {
            setJobSourceFilter(
              v === "manual" ? "manual" : v === "quotation" ? "quotation" : DEFAULT_PROJECT_JOBS_SOURCE,
            );
            setLevelFilter(undefined);
            setPlotFilter(undefined);
          }}
        /> */}
        {/* {jobSourceFilter !== "manual" ? (
          <>
            <CheckmarkSelect
              listLabel={t("filterLevel")}
              buttonAriaLabel={t("filterLevel")}
              options={levelOptions}
              value={levelFilter != null ? String(levelFilter) : ""}
              emptyLabel={t("filterAllLevels")}
              portaled
              searchable
              clearable
              className="w-full min-w-0 sm:w-44"
              onChange={(v) => {
                setLevelFilter(v ? Number.parseInt(v, 10) : undefined);
                setPlotFilter(undefined);
              }}
            />
            <CheckmarkSelect
              listLabel={t("filterPlot")}
              buttonAriaLabel={t("filterPlot")}
              options={plotOptions}
              value={plotFilter != null ? String(plotFilter) : ""}
              emptyLabel={t("filterAllPlots")}
              portaled
              searchable
              clearable
              disabled={plotOptions.length === 0}
              className="w-full min-w-0 sm:w-44"
              onChange={(v) => setPlotFilter(v ? Number.parseInt(v, 10) : undefined)}
            />
          </>
        ) : null} */}
      </div>

      {mass.selectedCount > 0 && !loading && !loadError ? (
        <div className="px-4 sm:px-6">
          <MassActionBar
            selectedIds={mass.selectedIds}
            config={mass.config}
            updateFields={massUpdateFields}
            onSuccess={mass.handleMassSuccess}
          />
        </div>
      ) : null}

      <div className={detailTabBodyClassName}>
        {loadError ? (
          <DashboardLoadErrorState
            message={loadError}
            onRetry={() => setRefreshNonce((n) => n + 1)}
          />
          ) : loading ? (
          <SurfaceShell className="rounded-none border-0">
            <div className="overflow-auto">
              <div className="animate-pulse">
                <DataTableScroll>
                  <DataTable>
                    <DataTableBody>
                      {Array.from({ length: Math.max(3, Math.min(rowsPerPage, 10)) }).map((_, r) => (
                        <DataTableRow key={r}>
                          {tableColumns.map((col) => (
                            <DataTableTd key={col.id}>
                              <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800" />
                            </DataTableTd>
                          ))}
                        </DataTableRow>
                      ))}
                    </DataTableBody>
                  </DataTable>
                </DataTableScroll>
              </div>
            </div>
          </SurfaceShell>
        ) : tableRows.length === 0 ? (
          <div className={detailTabStandaloneFillClassName}>
            <ListPageEmptyStates
              emptyStateKind={emptyStateKind}
              onboarding={{
                iconName: "jobs",
                title: t("emptyTitle"),
                description: t("emptyDescription"),
                action: null,
              }}
              onClearFilters={clearFilters}
            />
          </div>
        ) : (
          <div className={detailTabScrollFrameClassName}>
            <div className={detailTabScrollTableBodyClassName}>
              <EntityDataTable
                columns={tableColumns}
                rows={paginatedRows}
                onRowClick={(row) => openJobDetail(row.id)}
                getRowClassName={(row) => highlightClassName(row.id)}
                rowHighlightId={(row) => row.id}
                scrollClassName="rounded-none"
                fillHeight
              />
              {tableRows.length > 0 ? (
                <DataTablePaginationBar
                  pagination={{ current_page: page + 1, total_pages: totalPages, total_records: tableRows.length }}
                  summary={`Showing ${Math.min(page * rowsPerPage + 1, tableRows.length)}-${Math.min((page + 1) * rowsPerPage, tableRows.length)} of ${tableRows.length}`}
                  prevLabel="Prev"
                  nextLabel="Next"
                  onPrev={() => setPage((p) => Math.max(0, p - 1))}
                  onNext={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  onPageSelect={(p) => setPage(Math.max(0, Math.min(totalPages - 1, p - 1)))}
                  pageSizeControl={{
                    listLabel: tList("rowsPerPage"),
                    buttonAriaLabel: tList("rowsPerPage"),
                    value: rowsPerPage,
                    options: [{ value: "5", label: "5" }, { value: "10", label: "10" }, { value: "20", label: "20" }, { value: "50", label: "50" }],
                    onChange: (n) => { setRowsPerPage(n); setPage(0); },
                  }}
                />
              ) : null}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => (!deleting ? setDeleteOpen(false) : undefined)}
        onConfirm={() => void confirmDelete()}
        title={tJobs("deleteConfirmTitle")}
        body={tJobs("deleteConfirmBody")}
        highlight={deletingJob?.title}
        confirmLabel={tJobs("confirmDelete")}
        cancelLabel={tJobs("modal.cancel")}
        isBusy={deleting}
      />

      <AppModal
        open={exportPreviewOpen}
        onClose={() => setExportPreviewOpen(false)}
        title="Export Forms Preview"
        size="5xl"
        className="max-w-7xl"
      >
        <div className="h-[70vh] min-h-[400px] overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
          <iframe
            srcDoc={exportPreviewDocument}
            title="Exported forms preview"
            className="h-full w-full bg-white"
            sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          />
        </div>
      </AppModal>
    </div>
  );
}
