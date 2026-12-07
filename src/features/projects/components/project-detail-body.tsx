"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { DetailEntityLink, DetailSystemMetadataSection } from "@/shared/components/entity";
import { ProjectTypeChip } from "@/features/project-types/components/project-type-chip";
import type { ProjectType } from "@/features/project-types/types/project-type.types";
import { formatProjectTypeLabel } from "@/features/project-types/utils/project-type-display.util";
import { updateProject } from "@/features/projects/api/project.api";
import type { Project } from "@/features/projects/types/project.types";
import { getProjectClientId } from "@/features/projects/utils/project-client-id.util";
import { getProjectTypeId, resolveProjectTypeChipData } from "@/features/projects/utils/project-type-id.util";
import { fetchUsersPage } from "@/features/users/api/user.api";
import { useDropdownCatalogEpoch } from "@/shared/catalog/use-dropdown-catalog-epoch";
import {
  resolveAppRoleIdMap,
  userProfilesToSelectOptions,
} from "@/features/users/utils/load-users-by-role.util";
import { routes } from "@/shared/config/routes";
import { DetailEditableField } from "@/shared/components/layout/detail-editable-field";
import { DetailMultiValue, DetailMultiValueItem } from "@/shared/components/layout/detail-multi-value";
import {
  DetailBusinessCard,
  type DetailBusinessCardField,
} from "@/shared/components/layout/detail-business-card";
import {
  DetailMetricCard,
  DetailMetricsGrid,
  DetailPagePadding,
  DetailPanelCard,
  detailPageStackClassName,
} from "@/shared/components/layout/detail-metric-card";
import { useDetailPatch } from "@/shared/hooks/use-entity-detail-screen";
import { WorkflowColourStatusChip } from "@/shared/components/workflow-colour-status-chip";
import type { WorkflowColourStatus } from "@/shared/types/workflow-colour-status.types";
import type { CheckmarkSelectOption } from "@/shared/ui/checkmark-select";

function projectSiteListRows(
  detail: Project,
  siteLabel: string,
): { id: number; label: string }[] {
  const sites = detail.sites;
  if (!Array.isArray(sites) || sites.length === 0) return [];
  const rows: { id: number; label: string }[] = [];
  for (const entry of sites) {
    if (typeof entry === "number" && Number.isFinite(entry) && entry > 0) {
      rows.push({ id: entry, label: siteLabel });
    } else if (entry && typeof entry === "object" && typeof entry.id === "number") {
      const name = entry.site_name?.trim();
      rows.push({
        id: entry.id,
        label: name || siteLabel,
      });
    }
  }
  return rows;
}

function projectManagerRows(detail: Project): { id: number; label: string }[] {
  const rows: { id: number; label: string }[] = [];
  const seen = new Set<number>();

  const push = (id: number, label: string) => {
    if (!Number.isFinite(id) || id <= 0 || seen.has(id)) return;
    seen.add(id);
    rows.push({ id, label: label.trim() || `#${id}` });
  };

  if (Array.isArray(detail.manager_detail)) {
    for (const entry of detail.manager_detail) {
      const m = entry?.manager;
      if (!m || typeof m.id !== "number") continue;
      const full = `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim();
      const label = full || m.username?.trim() || m.email?.trim() || `#${m.id}`;
      push(m.id, label);
    }
  }

  if (rows.length === 0 && Array.isArray(detail.managers)) {
    for (const entry of detail.managers) {
      if (typeof entry === "number") {
        push(entry, `#${entry}`);
        continue;
      }
      if (entry && typeof entry === "object" && typeof entry.id === "number") {
        push(entry.id, entry.username?.trim() || entry.email?.trim() || `#${entry.id}`);
      }
    }
  }

  return rows;
}

function projectContactPersonRows(detail: Project): {
  id?: number;
  titleName: string;
  name: string;
  email: string;
  phone: string;
}[] {
  const raw =
    detail.contacts ??
    detail.project_contact_persons ??
    detail.contact_persons ??
    [];
  if (!Array.isArray(raw)) return [];

  return raw.map((entry) => {
    // Flat API shape: contact_name / contact_email / contact_phone / title_name
    const flatName = entry.contact_name ?? null;
    const flatEmail = entry.contact_email ?? null;
    const flatPhone = entry.contact_phone ?? null;
    const flatTitleName = entry.title_name ?? null;

    // Nested shape: entry.contact is a ref object
    const ref =
      entry.contact && typeof entry.contact === "object"
        ? (entry.contact as import("@/features/projects/types/project.types").ProjectContactPersonContactRef)
        : null;

    const name =
      flatName ||
      (ref
        ? `${ref.first_name ?? ""} ${ref.last_name ?? ""}`.trim() || ref.name?.trim() || ""
        : "");
    const email = flatEmail || ref?.email || "";
    const phone = flatPhone || ref?.phone || "";
    const titleName = flatTitleName || (typeof entry.title === "string" ? entry.title : "") || "";

    return { id: entry.id, titleName, name, email, phone };
  });
}

function resolveProjectStatusId(detail: Project): string {
  const status = detail.project_status;
  if (typeof status === "object" && status !== null && typeof status.id === "number") {
    return String(status.id);
  }
  if (typeof status === "number" && Number.isFinite(status)) {
    return String(status);
  }
  return "";
}

export function ProjectDetailBody({
  detail,
  dateFmt,
  dateOnlyFmt,
  clientName,
  clientOptions = [],
  projectTypeById = {},
  statusOptions = [],
  siteOptions = [],
  onSaved,
  businessCardFields,
}: {
  detail: Project;
  dateFmt: Intl.DateTimeFormat;
  dateOnlyFmt: Intl.DateTimeFormat;
  clientName: string | null;
  clientOptions?: CheckmarkSelectOption[];
  projectTypeById?: Record<number, ProjectType>;
  statusOptions?: WorkflowColourStatus[];
  siteOptions?: CheckmarkSelectOption[];
  /** Refresh detail after a successful quick-edit PATCH. */
  onSaved?: () => void;
  businessCardFields?: DetailBusinessCardField[];
}) {
  const t = useTranslations("Dashboard.projects");
  const tMeta = useTranslations("Dashboard.common.detail");
  const tActions = useTranslations("Dashboard.common.actions");
  const clientId = getProjectClientId(detail);
  const projectTypeId = getProjectTypeId(detail);
  const projectTypeChip = resolveProjectTypeChipData(detail, projectTypeById);
  const catalogEpoch = useDropdownCatalogEpoch(["users"]);
  const [managerOptions, setManagerOptions] = React.useState<CheckmarkSelectOption[]>([]);

  const clientSelectOptions = React.useMemo(() => {
    const options = [...clientOptions];
    if (clientId != null && clientName && !options.some((o) => o.value === String(clientId))) {
      options.unshift({ value: String(clientId), label: clientName });
    }
    return options;
  }, [clientOptions, clientId, clientName]);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const roleIds = await resolveAppRoleIdMap();
        const roleId = roleIds.get("manager");
        if (roleId == null) {
          if (!cancelled) setManagerOptions([]);
          return;
        }
        const { items } = await fetchUsersPage(1, 20, { role: roleId, dropdown: true });
        if (!cancelled) {
          setManagerOptions(userProfilesToSelectOptions(items));
        }
      } catch {
        if (!cancelled) setManagerOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [catalogEpoch]);

  const projectTypeSelectOptions = React.useMemo(() => {
    const options = Object.values(projectTypeById).map((row) => ({
      value: String(row.id),
      label: formatProjectTypeLabel(row),
    }));
    if (projectTypeId != null && !options.some((o) => o.value === String(projectTypeId))) {
      options.unshift({
        value: String(projectTypeId),
        label: projectTypeChip ? formatProjectTypeLabel(projectTypeChip) : `Type #${projectTypeId}`,
      });
    }
    return options;
  }, [projectTypeById, projectTypeId, projectTypeChip]);

  const start = detail.start_date?.slice(0, 10) ?? "";
  const end = detail.end_date?.slice(0, 10) ?? "";
  const siteRows = projectSiteListRows(detail, t("fields.site"));
  const managerRows = projectManagerRows(detail);
  const contactPersonRows = projectContactPersonRows(detail);

  const managerSelectOptions = React.useMemo(() => {
    const options = [...managerOptions];
    for (const row of managerRows) {
      if (!options.some((o) => o.value === String(row.id))) {
        options.unshift({ value: String(row.id), label: row.label });
      }
    }
    return options;
  }, [managerOptions, managerRows]);

  const projectStatus =
    typeof detail.project_status === "object" && detail.project_status !== null
      ? detail.project_status
      : undefined;

  const statusChip = projectStatus
    ? {
        status_name: projectStatus.name?.trim() || "—",
        bg_colour: projectStatus.bg_color ?? "#e2e8f0",
        text_colour: projectStatus.text_color ?? "#0f172a",
      }
    : null;

  const projectStatusSelectOptions = React.useMemo(
    () => statusOptions.map((s) => ({ value: String(s.id), label: s.status_name })),
    [statusOptions],
  );

  const patchField = useDetailPatch(
    (body: Parameters<typeof updateProject>[1]) => updateProject(detail.id, body),
    { success: t("updatedToast"), error: t("toggleActiveError") },
    onSaved,
  );

  return (
    <DetailPagePadding>
      <div className={detailPageStackClassName}>
        {businessCardFields && businessCardFields.length > 0 ? (
          <DetailBusinessCard fields={businessCardFields} />
        ) : null}
        <DetailPanelCard title={t("detail.sectionOverview")}>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left 2 columns: fields and description */}
            <div className="lg:col-span-2">
              <DetailMetricsGrid>
                {projectStatusSelectOptions.length > 0 ? (
                  <DetailEditableField
                    label={t("table.status")}
                    value={resolveProjectStatusId(detail)}
                    kind="select"
                    options={projectStatusSelectOptions}
                    editAriaLabel={tActions("edit")}
                    onSave={(next) => patchField({ project_status: Number(next) })}
                  >
                    <WorkflowColourStatusChip row={statusChip} fallbackLabel="—" />
                  </DetailEditableField>
                ) : (
                  <DetailMetricCard label={t("table.status")}>
                    <WorkflowColourStatusChip row={statusChip} fallbackLabel="—" />
                  </DetailMetricCard>
                )}
                <DetailEditableField
                  label={t("fields.name")}
                  value={detail.name}
                  kind="text"
                  required
                  requiredMessage={t("validation.name")}
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ name: next.trim() })}
                >
                  <span className="break-words font-semibold text-slate-900 dark:text-slate-100">{detail.name}</span>
                </DetailEditableField>
                <DetailEditableField
                  label={t("fields.client")}
                  value={clientId != null ? String(clientId) : ""}
                  kind="select"
                  options={clientSelectOptions}
                  selectSearchable
                  required
                  requiredMessage={t("validation.client")}
                  editAriaLabel={tActions("edit")}
                  onSave={async (next) => {
                    const nextId = Number.parseInt(next, 10);
                    if (!Number.isFinite(nextId) || nextId <= 0) return;
                    // Changing client clears sites (same as create/edit form).
                    await patchField({
                      client: nextId,
                      ...(clientId !== nextId ? { sites: [] } : {}),
                    });
                  }}
                >
                  {clientId ? (
                    <DetailEntityLink
                      href={`${routes.dashboard.clients}/${clientId}`}
                      className="break-words font-semibold text-blue-600 underline-offset-2 hover:underline dark:text-blue-400"
                    >
                      {clientName ?? "—"}
                    </DetailEntityLink>
                  ) : (
                    <span className="break-words text-slate-700 dark:text-slate-200">{clientName ?? "—"}</span>
                  )}
                </DetailEditableField>
                {projectTypeSelectOptions.length > 0 ? (
                  <DetailEditableField
                    label={t("fields.projectType")}
                    value={projectTypeId != null ? String(projectTypeId) : ""}
                    kind="select"
                    options={projectTypeSelectOptions}
                    selectSearchable
                    required
                    requiredMessage={t("validation.projectType")}
                    editAriaLabel={tActions("edit")}
                    onSave={(next) => patchField({ project_type: Number(next) })}
                  >
                    {projectTypeChip ? <ProjectTypeChip row={projectTypeChip} /> : <span>—</span>}
                  </DetailEditableField>
                ) : (
                  <DetailMetricCard label={t("fields.projectType")}>
                    {projectTypeChip ? <ProjectTypeChip row={projectTypeChip} /> : <span>—</span>}
                  </DetailMetricCard>
                )}
                <DetailEditableField
                  label={t("fields.startDate")}
                  value={start}
                  kind="date"
                  required
                  requiredMessage={t("validation.startDate")}
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ start_date: next.trim() })}
                >
                  {start ? dateOnlyFmt.format(new Date(`${start}T12:00:00`)) : null}
                </DetailEditableField>
                <DetailEditableField
                  label={t("fields.endDate")}
                  value={end}
                  kind="date"
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ end_date: next.trim() || null })}
                >
                  {end ? dateOnlyFmt.format(new Date(`${end}T12:00:00`)) : null}
                </DetailEditableField>
                <DetailEditableField
                  label={t("fields.manager")}
                  className="col-span-full"
                  kind="multiselect"
                  values={managerRows.map((row) => String(row.id))}
                  options={managerSelectOptions}
                  selectSearchable
                  editAriaLabel={tActions("edit")}
                  empty="—"
                  onSaveValues={(next) =>
                    patchField({
                      manager_ids: next.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0),
                    })
                  }
                >
                  <DetailMultiValue>
                    {managerRows.map((row) => (
                      <DetailMultiValueItem
                        key={row.id}
                        href={`${routes.dashboard.settingsUsers}/${row.id}`}
                        title={row.label}
                      >
                        {row.label}
                      </DetailMultiValueItem>
                    ))}
                  </DetailMultiValue>
                </DetailEditableField>
                <DetailEditableField
                  span="full"
                  label={t("fields.description")}
                  value={detail.description ?? ""}
                  kind="text"
                  multiline
                  textareaBox
                  required
                  requiredMessage={t("validation.description")}
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ description: next })}
                />
              </DetailMetricsGrid>
            </div>

            {/* Right column: Project Image */}
            <div className="flex flex-col">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Project Image
              </span>
              <div className="mt-2 flex flex-col">
                <div className="relative aspect-[16/10] w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-sm transition hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                  {detail.project_image ? (
                    <a
                      href={detail.project_image}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block h-full w-full cursor-zoom-in"
                      title="Open full size image"
                    >
                      <img
                        src={detail.project_image}
                        alt={detail.name || "Project cover"}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    </a>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-slate-400 dark:text-slate-600">
                      <span className="text-xs">No project image uploaded</span>
                    </div>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">
                  Project cover preview
                </p>
              </div>
            </div>
          </div>
        </DetailPanelCard>

        <DetailPanelCard title={t("detail.panelSites")}>
          <DetailEditableField
            label={t("fields.sites")}
            kind="multiselect"
            values={siteRows.map((row) => String(row.id))}
            options={siteOptions}
            editAriaLabel={tActions("edit")}
            empty="—"
            onSaveValues={(next) =>
              patchField({
                sites: next.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0),
              })
            }
          >
            <DetailMultiValue>
              {siteRows.map((row) => (
                <DetailMultiValueItem
                  key={row.id}
                  href={`${routes.dashboard.sites}/${row.id}`}
                  title={row.label}
                >
                  {row.label}
                </DetailMultiValueItem>
              ))}
            </DetailMultiValue>
          </DetailEditableField>
        </DetailPanelCard>

        <DetailPanelCard title={t("detail.panelContactPersons")}>
          {contactPersonRows.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {t("detail.contactPersonsEmpty")}
            </p>
          ) : (
            <div className="w-full">
              {/* Rows */}
              {contactPersonRows.map((row, idx) => (
                <div key={row.id ?? idx} className="w-full flex px-10">
                  <div
                    className="grid items-baseline gap-x-6 gap-y-0 py-2 text-sm text-slate-700 dark:text-slate-300 w-full"
                    style={{ gridTemplateColumns: "auto 1fr 1fr 1fr" }}
                  >
                  <span className="w-fit rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold leading-none text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                    {row.titleName || "—"}
                  </span>
                  <span className="truncate leading-none">
                    {row.name || "—"}
                  </span>
                  <span className="truncate leading-none text-slate-500 dark:text-slate-400">
                    {row.email || "—"}
                  </span>
                  <span className="truncate leading-none text-slate-500 dark:text-slate-400">
                    {row.phone || "—"}
                  </span>
                </div>
                </div>
              ))}
            </div>
          )}
        </DetailPanelCard>

        <DetailSystemMetadataSection
          createdAt={detail.created_at}
          modifiedAt={detail.modified_at}
          dateFmt={dateFmt}
          createdBy={detail.created_by}
          modifiedBy={detail.modified_by}
          labels={{
            sectionTitle: tMeta("systemMetadata"),
            createdAt: t("fields.createdAt"),
            updatedAt: t("fields.updatedAt"),
            createdBy: t("fields.createdBy"),
            modifiedBy: tMeta("modifiedBy"),
            notModifiedYet: tMeta("notModifiedYet"),
          }}
        />
      </div>
    </DetailPagePadding>
  );
}
