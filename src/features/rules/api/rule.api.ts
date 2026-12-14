import api from "@/core/api/axios";
import { assertApiSuccess, type ApiEnvelope } from "@/core/types/api.types";
import { RULE_PATHS } from "@/features/rules/api/rule.paths";
import { parseListApiPage } from "@/shared/utils/list-dropdown-fetch.util";

/** Summary row (list API) */
export type FormRenderRuleSummary = {
  id: number;
  rule_name: string;
  form_name: string;
  form_id: number;
  project_form: number | null;
  dynamic_form: number | null;
  blocks_count: number;
};

/** Individual rule item inside a form-render-rules group */
export type FormRenderRuleItem = {
  id: number;
  rule?: number;
  organization?: number;
  project_form?: number;
  dynamic_form?: number | null;
  section_code: string;
  section_label: string;
  display_order: number;
  action_api_names: string[];
  trigger_condition: {
    field: string;
    value: string;
    operator: string;
  } | null;
  default_category: string;
  default_timescale: string;
  default_severity: string;
  description?: string;
  missing_data_behavior?: string;
  action_delimiter?: string;
  ignore_values: string[];
  items?: number | {
    id: number;
    name: string;
    sku?: string;
    image?: string;
    is_composite?: boolean;
  } | null;
  file?: string | null;
  attachment?: string | null;
  is_composite?: boolean;
  created_at?: string;
  modified_at?: string | null;
};

/** A rule group returned by the detail endpoint, normalized to `rules`. */
export type FormRenderRuleGroup = {
  id: number;
  organization?: number;
  rule_name: string;
  form_type?: string;
  project_form: number | null;
  project_form_info: { id: number; name: string } | null;
  dynamic_form: number | null;
  dynamic_form_info: { id: number; name: string } | null;
  rules: FormRenderRuleItem[];
};

function normalizeFormRenderRuleGroup(rawGroup: unknown): FormRenderRuleGroup {
  if (!rawGroup || typeof rawGroup !== "object") {
    throw new Error("Unexpected form render rule group.");
  }
  const group = rawGroup as Record<string, unknown>;
  const rawRules = Array.isArray(group.rule_bloks)
    ? group.rule_bloks
    : Array.isArray(group.rules)
      ? group.rules
      : [];
  return {
    id: Number(group.id),
    organization:
      typeof group.organization === "number" ? group.organization : undefined,
    rule_name: String(group.rule_name ?? ""),
    form_type: typeof group.form_type === "string" ? group.form_type : undefined,
    project_form:
      typeof group.project_form === "number" ? group.project_form : null,
    project_form_info:
      group.project_form_info && typeof group.project_form_info === "object"
        ? (group.project_form_info as { id: number; name: string })
        : null,
    dynamic_form:
      typeof group.dynamic_form === "number" ? group.dynamic_form : null,
    dynamic_form_info:
      group.dynamic_form_info && typeof group.dynamic_form_info === "object"
        ? (group.dynamic_form_info as { id: number; name: string })
        : null,
    rules: rawRules as FormRenderRuleItem[],
  };
}

/** Pagination metadata returned by form-render-rules endpoints */
export type FormRenderRulePagination = {
  total_records: number;
  total_pages: number;
  current_page: number;
  page_size: number;
  next: string | null;
  previous: string | null;
};

export type FormRenderRuleGroupPage = {
  groups: FormRenderRuleGroup[];
  pagination: FormRenderRulePagination;
};

function normalizeList<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];

  let response = data;
  if (response && typeof response === "object" && "data" in response) {
    if ("success" in response) {
      assertApiSuccess(response as ApiEnvelope<unknown>);
    }
    response = (response as { data: unknown }).data;
  }
  if (Array.isArray(response)) return response as T[];
  if (
    response &&
    typeof response === "object" &&
    "results" in response &&
    Array.isArray((response as { results?: unknown }).results)
  ) {
    return (response as { results: T[] }).results;
  }
  throw new Error("Unexpected form render rules list response.");
}

export async function fetchFormRenderRules(
  params?: { dropdown?: boolean },
): Promise<FormRenderRuleSummary[]> {
  const { data } = await api.get<unknown>(RULE_PATHS.list(params));
  const rawGroups = normalizeList<Record<string, unknown>>(data);
  return rawGroups.map((group) => {
    const id = Number(group.id ?? group.form_id);
    if (!Number.isFinite(id)) {
      throw new Error("Form render rule is missing a valid id.");
    }

    const projectForm =
      group.project_form == null ? Number.NaN : Number(group.project_form);
    const dynamicForm =
      group.dynamic_form == null ? Number.NaN : Number(group.dynamic_form);
    const formId = Number.isFinite(projectForm)
      ? projectForm
      : Number.isFinite(dynamicForm)
        ? dynamicForm
        : Number(group.form_id ?? id);
    const projectFormInfo =
      group.project_form_info && typeof group.project_form_info === "object"
        ? (group.project_form_info as Record<string, unknown>)
        : null;
    const dynamicFormInfo =
      group.dynamic_form_info && typeof group.dynamic_form_info === "object"
        ? (group.dynamic_form_info as Record<string, unknown>)
        : null;
    const blocks = Array.isArray(group.rule_bloks)
      ? group.rule_bloks
      : Array.isArray(group.rules)
        ? group.rules
        : [];
    const blocksCount = Number(group.blocks_count);
    const ruleName = String(group.rule_name ?? "");
    const formName = String(
      projectFormInfo?.name ??
        dynamicFormInfo?.name ??
        group.form_name ??
        (Number.isFinite(formId) ? `Form #${formId}` : "Unknown form"),
    );

    return {
      id,
      rule_name: ruleName,
      form_name: formName,
      form_id: formId,
      project_form: Number.isFinite(projectForm) ? projectForm : null,
      dynamic_form: Number.isFinite(dynamicForm) ? dynamicForm : null,
      blocks_count: Number.isFinite(blocksCount) ? blocksCount : blocks.length,
    };
  });
}

export async function fetchFormRenderRulesByProjectForm(
  projectFormId: number | string,
  params?: { page?: number; page_size?: number },
): Promise<FormRenderRuleGroupPage> {
  const { data } = await api.get<unknown>(RULE_PATHS.byProjectForm(projectFormId, params));
  const response =
    data && typeof data === "object" && "data" in data
      ? (data as { data: unknown }).data
      : data;
  const rawGroups = Array.isArray(response)
    ? response
    : response &&
        typeof response === "object" &&
        "results" in response &&
        Array.isArray((response as { results: unknown }).results)
      ? (response as { results: unknown[] }).results
      : null;
  if (!rawGroups) {
    throw new Error("Unexpected form render rules response.");
  }
  const groups: FormRenderRuleGroup[] = rawGroups.map(
    normalizeFormRenderRuleGroup,
  );

  const rawPagination =
    data && typeof data === "object" && "pagination" in data
      ? (data as { pagination?: Partial<FormRenderRulePagination> }).pagination
      : undefined;

  const pagination: FormRenderRulePagination = {
    total_records: rawPagination?.total_records ?? groups.length,
    total_pages: rawPagination?.total_pages ?? 1,
    current_page: rawPagination?.current_page ?? params?.page ?? 1,
    page_size: rawPagination?.page_size ?? params?.page_size ?? 10,
    next: rawPagination?.next ?? null,
    previous: rawPagination?.previous ?? null,
  };

  return { groups, pagination };
}

export async function fetchFormRenderRuleById(
  ruleId: number | string,
): Promise<FormRenderRuleGroup> {
  const { data } = await api.get<unknown>(RULE_PATHS.detail(ruleId));
  let response = data;
  if (response && typeof response === "object" && "data" in response) {
    if ("success" in response) {
      assertApiSuccess(response as ApiEnvelope<unknown>);
    }
    response = (response as { data: unknown }).data;
  }
  if (Array.isArray(response)) {
    response = response[0];
  }
  return normalizeFormRenderRuleGroup(response);
}

export type CreateFormRenderRulePayload = {
  project_form: number;
  dynamic_form?: number | null;
  section_code: string;
  section_label: string;
  display_order: number;
  action_api_names: string[];
  trigger_condition: {
    field: string;
    value: string;
    operator: string;
  } | null;
  default_category: string;
  default_timescale: string;
  default_severity: string;
  ignore_values: string[];
  items?: number | null;
  is_composite?: boolean;
  file?: File | null;
};

export type CreateFormRenderRuleGroupPayload = {
  rule_name: string;
  project_form: number;
  rule_bloks: Array<Omit<CreateFormRenderRulePayload, "project_form" | "file">>;
};

export type UpdateFormRenderRuleGroupPayload = {
  rule_name: string;
  project_form: number;
  rule_bloks: Array<
    Partial<Omit<CreateFormRenderRulePayload, "project_form">> & { id?: number }
  >;
  deleted_rule_block_ids: number[];
};

function toRuleFormData(payload: Partial<CreateFormRenderRulePayload>): FormData {
  const fd = new FormData();
  const { file, ...jsonFields } = payload;
  fd.append("JSONString", JSON.stringify(jsonFields));
  if (file instanceof File) {
    fd.append("file", file);
  }
  return fd;
}

export async function createFormRenderRule(
  payload: CreateFormRenderRulePayload,
): Promise<FormRenderRuleItem> {
  const { data } = await api.post<ApiEnvelope<FormRenderRuleItem> | FormRenderRuleItem>(
    RULE_PATHS.create,
    toRuleFormData(payload),
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  if (data && typeof data === "object" && "success" in data) {
    assertApiSuccess(data);
    return data.data;
  }
  return data;
}

export async function createFormRenderRuleGroup(
  payload: CreateFormRenderRuleGroupPayload,
  files: Array<File | null>,
): Promise<number | null> {
  const formData = new FormData();
  formData.append("JSONString", JSON.stringify(payload));
  files.forEach((file, index) => {
    if (file instanceof File) {
      formData.append(`rule_bloks[${index}][file]`, file);
    }
  });

  const { data } = await api.post<unknown>(RULE_PATHS.create, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  let response = data;
  if (response && typeof response === "object" && "data" in response) {
    if ("success" in response) {
      assertApiSuccess(response as ApiEnvelope<unknown>);
    }
    response = (response as { data: unknown }).data;
  }
  if (Array.isArray(response)) response = response[0];
  if (!response || typeof response !== "object" || !("id" in response)) return null;
  const id = Number((response as { id: unknown }).id);
  return Number.isFinite(id) ? id : null;
}

export async function updateFormRenderRuleGroup(
  ruleId: number | string,
  payload: UpdateFormRenderRuleGroupPayload,
): Promise<void> {
  const formData = new FormData();
  const ruleBloks = payload.rule_bloks.map((block, index) => {
    const { file, ...jsonFields } = block;
    if (file instanceof File) {
      formData.append(`rule_bloks[${index}][file]`, file);
    }
    return file === null ? { ...jsonFields, file: null } : jsonFields;
  });
  formData.append(
    "JSONString",
    JSON.stringify({ ...payload, rule_bloks: ruleBloks }),
  );

  const { data } = await api.patch<unknown>(
    RULE_PATHS.update(ruleId),
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  if (data && typeof data === "object" && "success" in data) {
    assertApiSuccess(data as ApiEnvelope<unknown>);
  }
}

export type UpdateFormRenderRulePayload = Partial<CreateFormRenderRulePayload>;

export async function updateFormRenderRule(
  ruleId: number | string,
  payload: UpdateFormRenderRulePayload,
): Promise<FormRenderRuleItem> {
  const { data } = await api.patch<ApiEnvelope<FormRenderRuleItem> | FormRenderRuleItem>(
    RULE_PATHS.update(ruleId),
    toRuleFormData(payload),
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  if (data && typeof data === "object" && "success" in data) {
    assertApiSuccess(data);
    return data.data;
  }
  return data;
}

export async function deleteFormRenderRule(ruleId: number | string): Promise<void> {
  const { data } = await api.delete<ApiEnvelope<unknown> | unknown>(RULE_PATHS.delete(ruleId));
  if (data && typeof data === "object" && "success" in data) {
    assertApiSuccess(data as ApiEnvelope<unknown>);
  }
}

export type ProjectFormOption = {
  id: number;
  name: string;
};

export type ProjectFormOptionsPage = {
  items: ProjectFormOption[];
  hasMore: boolean;
};

function isPublishedForm(value: unknown): boolean {
  return (
    value === true ||
    value === 1 ||
    (typeof value === "string" && ["true", "1"].includes(value.trim().toLowerCase()))
  );
}

export async function fetchPublishedProjectFormOptionsPage(
  search = "",
  page = 1,
  pageSize = 20,
): Promise<ProjectFormOptionsPage> {
  const query = search.trim();
  const { data } = await api.get<unknown>(RULE_PATHS.projectForms, {
    params: {
      page,
      page_size: pageSize,
      is_published: true,
      ...(query ? { search: query } : {}),
    },
  });
  const response = parseListApiPage<Record<string, unknown>>(data, pageSize);
  const items = response.items.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    if (!isPublishedForm(item.is_published)) return [];
    const id = Number(item.id);
    if (!Number.isFinite(id) || id <= 0) return [];
    return [{
      id,
      name: String(item.name ?? item.form_name ?? item.title ?? `Form #${id}`),
    }];
  });

  return {
    items,
    hasMore:
      response.pagination.next != null ||
      response.pagination.current_page < response.pagination.total_pages,
  };
}

export type FormMetadataField = {
  id?: number | string;
  api_name: string;
  label: string;
  field_type: string;
  options: string[];
};

export type FormMetadataSection = {
  id: number | string;
  code: string;
  label: string;
  fields: FormMetadataField[];
};

export async function fetchProjectFormOptions(search = ""): Promise<ProjectFormOption[]> {
  const query = search.trim();
  const { data } = await api.get<unknown>(RULE_PATHS.projectForms, {
    params: query ? { search: query } : undefined,
  });
  const raw = Array.isArray(data)
    ? data
    : data && typeof data === "object" && "data" in data
    ? Array.isArray((data as { data: unknown }).data)
      ? (data as { data: unknown[] }).data
      : (data as { data?: { results?: unknown[] } }).data?.results ?? []
    : data && typeof data === "object" && "results" in data
    ? (data as { results: unknown[] }).results
    : [];

  return raw
    .map((item) => {
      const rec = item as Record<string, unknown>;
      const draftValue = rec.is_draft;
      const isDraft =
        draftValue === true ||
        draftValue === 1 ||
        (typeof draftValue === "string" &&
          ["true", "1"].includes(draftValue.trim().toLowerCase()));
      if (isDraft) return null;

      const id = Number(rec.id);
      const name = String(rec.name ?? rec.form_name ?? rec.title ?? `Form #${id}`);
      return Number.isFinite(id) ? { id, name } : null;
    })
    .filter((x): x is ProjectFormOption => x !== null);
}

export async function fetchProjectFormMetadata(
  projectFormId: number | string,
): Promise<FormMetadataSection[]> {
  const { data } = await api.get<unknown>(RULE_PATHS.projectFormMetadata(projectFormId));
  const root =
    data && typeof data === "object" && "data" in data
      ? (data as { data: Record<string, unknown> }).data
      : (data as Record<string, unknown>);

  const rawSections = Array.isArray(root?.sections)
    ? (root.sections as Record<string, unknown>[])
    : [];

  return rawSections.map((sec, idx) => {
    const rawFields = Array.isArray(sec.fields)
      ? (sec.fields as Record<string, unknown>[])
      : [];
    const fields: FormMetadataField[] = rawFields
      .map((f) => {
        const config = (f.config as Record<string, unknown> | undefined) ?? undefined;
        const rawOpts = Array.isArray(f.options)
          ? f.options
          : Array.isArray(config?.options)
          ? config.options
          : [];
        const options = rawOpts
          .map((opt) => {
            if (typeof opt === "string" || typeof opt === "number") return String(opt);
            if (opt && typeof opt === "object") {
              const rec = opt as Record<string, unknown>;
              return String(rec.value ?? rec.label ?? "");
            }
            return "";
          })
          .filter((v) => v.length > 0);

        return {
          id: (f.id as number | string | undefined) ?? undefined,
          api_name: String(f.api_name ?? f.name ?? f.key ?? ""),
          label: String(f.label ?? f.title ?? f.api_name ?? f.name ?? ""),
          field_type: String(f.field_type ?? f.type ?? "single_line"),
          options,
        };
      })
      .filter((f) => f.api_name.length > 0);

    const code = String(sec.section_code ?? sec.code ?? `c${idx + 1}`);
    const label = String(sec.section_label ?? sec.label ?? sec.title ?? sec.name ?? code);
    return {
      id: (sec.id as number | string | undefined) ?? code,
      code,
      label,
      fields,
    };
  });
}
