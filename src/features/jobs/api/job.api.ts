import api from "@/core/api/axios";
import type { EntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { parseEntityAttachmentsLibrary } from "@/shared/attachments/entity-attachments-library.util";
import { ApiBusinessError } from "@/core/errors/api-business-error";
import type { ApiEnvelope } from "@/core/types/api.types";
import { assertApiSuccess } from "@/core/types/api.types";
import { JOB_PATHS } from "./job.paths";
import type { EntityAttachmentWriteRef } from "@/shared/attachments/entity-attachment.types";
import { updateEntityAttachments } from "@/shared/attachments/update-entity-attachments.util";
import { fetchAllEntityIds } from "@/shared/mass-actions";
import {
  applyDropdownListParam,
  resolveDropdownListPages,
  parseListApiPage,
} from "@/shared/utils/list-dropdown-fetch.util";
import type {
  Job,
  JobChecklistUpdateItem,
  JobCreateFromQuotationPayload,
  JobCreatePayload,
  JobListResponse,
  JobUpdatePayload,
} from "../types/job.types";

function assertEnvelopeSuccess(envelope: { success: boolean; message?: string }) {
  if (!envelope.success) {
    const msg = typeof envelope.message === "string" ? envelope.message : "Request failed";
    throw new ApiBusinessError(msg);
  }
}

export type JobListFilters = {
  search?: string;
  is_active?: boolean;
  job_status?: number;
  assigned_worker?: number;
  /** Filter jobs belonging to a client (when supported by API). */
  client?: number;
  job_category?: string;
  job_type?: string;
  /**
   * List/card payload shape — `GET jobs/?view=list`.
   * Use for table and card UI so the API returns the slim list fields.
   */
  view?: "list";
  /**
   * Jobs linked to a quotation — `GET jobs/?quotations=<id>`.
   * Service quotes usually return one job; project quotes may return several.
   */
  quotations?: number;
  /** Alias for `quotations`. */
  quote?: number;
  project?: number;
  dropdown?: boolean;
};

type JobRequestOptions = {
  silent?: boolean;
};

export async function fetchJobsPage(
  page = 1,
  pageSize = 20,
  filters?: JobListFilters,
  options?: JobRequestOptions,
  
): Promise<{ items: Job[]; pagination: JobListResponse["pagination"] }> {
  const params: Record<string, string | number | boolean> = { page, page_size: pageSize };
  const q = filters?.search?.trim();
  if (q) params.search = q;
  if (typeof filters?.is_active === "boolean") params.is_active = String(filters.is_active);
  if (typeof filters?.job_status === "number" && Number.isFinite(filters.job_status)) {
    params.job_status = filters.job_status;
  }
  if (typeof filters?.assigned_worker === "number" && Number.isFinite(filters.assigned_worker)) {
    params.assigned_worker = filters.assigned_worker;
  }
  if (typeof filters?.client === "number" && Number.isFinite(filters.client) && filters.client > 0) {
    params.client = filters.client;
  }
  if (filters?.job_category) {
    params.job_category = filters.job_category;
  }
  if (filters?.view) {
    params.view = filters.view;
  }

  if (filters?.job_type) {
    params.job_type = filters.job_type;
  }
  const quotationId =
    typeof filters?.quotations === "number" && Number.isFinite(filters.quotations) && filters.quotations > 0
      ? filters.quotations
      : typeof filters?.quote === "number" && Number.isFinite(filters.quote) && filters.quote > 0
        ? filters.quote
        : null;
  if (quotationId != null) {
    params.quotations = quotationId;
  }
  if (typeof filters?.project === "number" && Number.isFinite(filters.project) && filters.project > 0) {
    params.project = filters.project;
  }
  applyDropdownListParam(params, filters?.dropdown);

  return resolveDropdownListPages({
    dropdown: filters?.dropdown,
    silent: options?.silent,
    fetchFirst: async () => {
      const { data } = await api.get<JobListResponse>(JOB_PATHS.list, {
        params,
        skipErrorToast: options?.silent === true,
      });
      return parseListApiPage(data, pageSize);
    },
  });
}

/** Collect every job id matching list filters (all pages). */
export async function fetchAllJobIds(
  filters?: JobListFilters,
  options?: JobRequestOptions,
): Promise<number[]> {
  return fetchAllEntityIds((page, pageSize) => fetchJobsPage(page, pageSize, filters, options));
}

export async function fetchJob(id: number, options?: JobRequestOptions): Promise<Job> {
  const { data } = await api.get<ApiEnvelope<Job>>(JOB_PATHS.detail(id), {
    skipErrorToast: options?.silent === true,
  });
  assertApiSuccess(data);
  return data.data;
}

function parseJobCreateResponse(data: ApiEnvelope<Job> | JobListResponse): Job {
  if ("pagination" in data && Array.isArray(data.data) && data.data[0]) {
    assertEnvelopeSuccess(data);
    return data.data[0];
  }
  assertApiSuccess(data as ApiEnvelope<Job>);
  return (data as ApiEnvelope<Job>).data;
}

export async function createJob(body: JobCreatePayload): Promise<Job> {
  const { data } = await api.post<ApiEnvelope<Job> | JobListResponse>(JOB_PATHS.list, body);
  return parseJobCreateResponse(data);
}

/** Backend creates a job from a quotation. */
export async function createJobFromQuotation(quotationId: number): Promise<Job> {
  const body: JobCreateFromQuotationPayload = { quotation_id: quotationId };
  const { data } = await api.post<ApiEnvelope<Job> | JobListResponse>(JOB_PATHS.createFromQuotation, body);
  return parseJobCreateResponse(data);
}

export async function updateJob(id: number, body: JobUpdatePayload): Promise<Job> {
  const { data } = await api.patch<ApiEnvelope<Job>>(JOB_PATHS.detail(id), body);
  assertApiSuccess(data);
  return data.data;
}

import type { JobFolder } from "@/features/jobs/types/job-folder.types";

export async function fetchJobFolders(id: number): Promise<EntityAttachmentsLibrary> {
  try {
    const { data } = await api.get(JOB_PATHS.folders(id));
    return parseEntityAttachmentsLibrary(data);
  } catch {
    return { folders: [], files: [], rootFiles: [] } satisfies EntityAttachmentsLibrary;
  }
}

export async function createJobFolder(entityId: number, name: string): Promise<JobFolder> {
  const { data } = await api.post<ApiEnvelope<JobFolder> | JobFolder>(JOB_PATHS.folders(entityId), { name });
  if (data && typeof data === "object" && "data" in data && data.data) return data.data;
  return data as JobFolder;
}

export async function updateJobFolder(entityId: number, folderId: number, name: string): Promise<JobFolder> {
  const { data } = await api.patch<ApiEnvelope<JobFolder> | JobFolder>(JOB_PATHS.folderDetail(entityId, folderId), { name });
  if (data && typeof data === "object" && "data" in data && data.data) return data.data;
  return data as JobFolder;
}

export async function deleteJobFolder(entityId: number, folderId: number): Promise<void> {
  await api.delete(JOB_PATHS.folderDetail(entityId, folderId));
}

export async function updateJobAttachments(
  id: number,
  refs: EntityAttachmentWriteRef[],
  options?: { folderId?: number | null },
): Promise<Job> {
  return updateEntityAttachments<Job>(JOB_PATHS.detail(id), refs, options);
}

export async function updateJobChecklists(
  id: number,
  checklists: JobChecklistUpdateItem[],
): Promise<Job> {
  return updateJob(id, { checklists });
}

export async function deleteJob(id: number): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<null>>(JOB_PATHS.detail(id));
  assertApiSuccess(data);
}

export type JobQualityAssurancePayload =
  | { status: "approved"; submission_id?: number; remarks?: string; pin_ids?: number[] }
  | { status: "rejected"; remarks: string; submission_id?: number; pin_ids?: number[] };

export async function submitJobQualityAssurance(
  jobId: number,
  body: JobQualityAssurancePayload,
): Promise<void> {
  const { data } = await api.post<ApiEnvelope<unknown>>(JOB_PATHS.qualityAssurance(jobId), body);
  assertApiSuccess(data);
}

