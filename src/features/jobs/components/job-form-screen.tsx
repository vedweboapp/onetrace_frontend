"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { usePathname, useRouter } from "@/i18n/navigation";
import { fetchClient, fetchClientsPage } from "@/features/clients/api/client.api";
import { clientToSelectOption, clientsToSelectOptions } from "@/features/clients/utils/client-select-options.util";
import { fetchContactsPage } from "@/features/contacts/api/contact.api";
import { formatContactOptionLabel } from "@/features/contacts/utils/contact-name.util";
import { fetchFormsPage } from "@/features/forms/api/forms.api";
import { fetchJobStatusesPage } from "@/features/job-status/api/job-status.api";
import { createJob, fetchJob, updateJob } from "@/features/jobs/api/job.api";
import { JobContactPersonsFields } from "@/features/jobs/components/job-contact-persons-fields";
import { JobFormLevelsSection } from "@/features/jobs/components/job-form-levels-section";
import { createJobFormSchema, type JobFormValues } from "@/features/jobs/schemas/job-form-schema";
import { fetchChecklistTypesPage } from "@/features/checklist-types/api/checklist-type.api";
import {
  emptyJobFormDefaults,
  jobFormSelectOptions,
  jobToFormDefaults,
  mapJobFormToPayload,
} from "@/features/jobs/utils/job-form-map";
import {
  buildJobLevelsUpdatePayload,
  collectPinIdsFromJobLevels,
  extractJobLevelsFromJob,
  jobWasCreatedFromPins,
} from "@/features/jobs/utils/job-levels.util";
import { jobChecklistEntries } from "@/features/jobs/utils/job-nested-fields.util";
import type { JobLevelSnapshot } from "@/features/jobs/types/job.types";
import type { JobUpdatePayload } from "@/features/jobs/types/job.types";
import type { Drawing } from "@/features/projects/types/drawing.types";
import { resolveDefaultJobStatusId } from "@/features/jobs/utils/job-default-status.util";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import { formatMoneyDisplay, parseMoneyValue } from "@/features/invoices/utils/invoice-money.util";
import { fetchItemsPage } from "@/features/items/api/item.api";
import { fetchProject, fetchProjectsPage } from "@/features/projects/api/project.api";
import { getProjectTypeId } from "@/features/projects/utils/project-type-id.util";
import { fetchSite, fetchSitesPage } from "@/features/sites/api/site.api";
import { cn } from "@/core/utils/http.util";
import { toastError, toastSuccess } from "@/shared/feedback/app-toast";
import { reportFormSubmitApiError } from "@/shared/form/report-form-api-error.util";
import { FIELD_MAX_LENGTH, rhfRegisterOptions } from "@/shared/form";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import { routes } from "@/shared/config/routes";
import { useDropdownCatalogEpoch } from "@/shared/catalog/use-dropdown-catalog-epoch";
import { useQuickCreate } from "@/shared/hooks/use-quick-create";
import { useQuickCreateReturn } from "@/shared/hooks/use-quick-create-return";
import { buildEntityDetailHrefAfterSave, buildPathWithStoredBack, mergeUrlQueryParam, pathWithoutQueryAndHash, sanitizeJobsBackHref } from "@/shared/utils/detail-from-list.util";
import { useFormBackUrl } from "@/shared/hooks/use-entity-detail-back";
import { ensureCheckmarkOption } from "@/shared/utils/checkmark-options.util";
import { checkmarkOptionsExcludingUsed } from "@/shared/utils/checkmark-options-excluding.util";
import {
  QUICK_CREATE_SELECT_TARGET_PARAM,
  hrefAfterEntityCreate,
} from "@/shared/utils/quick-create-navigation.util";
import { saveQuickCreateFormDraft } from "@/shared/utils/quick-create-form-draft.util";
import {
  AppButton,
  CheckmarkSelect,
  FieldErrorText,
  FieldGroup,
  FormFieldRow,
  MoneyInput,
  NumericInput,
  MultiCheckSelect,
  RequiredMark,
  SurfaceShell,
  surfaceInputClassName,
  surfaceTextareaClassName,
  dashboardPageSurfaceClassName,
} from "@/shared/ui";

type Props = {
  mode: "create" | "edit";
  jobId?: number;
};

type Option = { value: string; label: string };

export function JobFormScreen({ mode, jobId }: Props) {
  const catalogEpoch = useDropdownCatalogEpoch([
    "clients",
    "projects",
    "sites",
    "forms",
    "groups",
    "items",
    "checklistTypes",
    "jobStatuses",
  ]);
  const t = useTranslations("Dashboard.jobs");
  const tItems = useTranslations("Dashboard.items");
  const tGroups = useTranslations("Dashboard.groups");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const jobsListHref = React.useMemo(() => {
    const needle = routes.dashboard.jobs;
    const i = pathname.indexOf(needle);
    return i >= 0 ? pathname.slice(0, i + needle.length) : needle;
  }, [pathname]);
  const listBack = useFormBackUrl("jobs", jobsListHref);
  const isEdit = mode === "edit";

  const [saving, setSaving] = React.useState(false);
  const [loadingExisting, setLoadingExisting] = React.useState(isEdit);
  const [screenError, setScreenError] = React.useState<string | null>(null);
  const [formOptions, setFormOptions] = React.useState<Option[]>([]);
  const [jobStatusOptions, setJobStatusOptions] = React.useState<Option[]>([]);
  const [clientOptions, setClientOptions] = React.useState<Option[]>([]);
  const [contactOptions, setContactOptions] = React.useState<Option[]>([]);
  const [projectOptions, setProjectOptions] = React.useState<Option[]>([]);
  const [siteOptions, setSiteOptions] = React.useState<Option[]>([]);
  const pendingContactRowRef = React.useRef<number | null>(null);
  const [contactsRefreshKey, setContactsRefreshKey] = React.useState(0);
  const [groupOptions, setGroupOptions] = React.useState<Option[]>([]);
  const [itemOptions, setItemOptions] = React.useState<Option[]>([]);
  const [itemPriceById, setItemPriceById] = React.useState<Map<number, number>>(new Map());
  const [itemGroupById, setItemGroupById] = React.useState<Map<number, number | null>>(new Map());
  const [groupItemIdsByGroupId, setGroupItemIdsByGroupId] = React.useState<Map<number, Set<number>>>(new Map());
  const [jobFromPins, setJobFromPins] = React.useState(false);
  const [initialJobLevels, setInitialJobLevels] = React.useState<JobLevelSnapshot[]>([]);
  const [selectedPinIds, setSelectedPinIds] = React.useState<Set<number>>(() => new Set());
  const [checklistOptions, setChecklistOptions] = React.useState<Option[]>([]);
  const [checklistLoading, setChecklistLoading] = React.useState(false);
  const [checklistSearch, setChecklistSearch] = React.useState<string>("");
  const [formSearch, setFormSearch] = React.useState<string>("");
  const [formsLoading, setFormsLoading] = React.useState(false);
  const [projectSearch, setProjectSearch] = React.useState<string>("");
  const [projectTypeId, setProjectTypeId] = React.useState<number | null>(null);
  const [projectLocations, setProjectLocations] = React.useState<Drawing[]>([]);

  const handleProjectLocationsChange = React.useCallback((locations: Drawing[]) => {
    setProjectLocations(locations);
  }, []);

  const schema = React.useMemo(
    () =>
      createJobFormSchema({
        client: t("validation.client"),
        assignedWorker: t("validation.assignedWorker"),
        startDate: t("validation.startDate"),
        optionalId: t("validation.optionalId"),
        compositeQuantity: t("validation.compositeQuantity"),
        requiredChecklist: t("validation.requiredChecklist"),
        contactPersonTitle: t("validation.contactPersonTitle"),
        contactPerson: t("validation.contactPerson"),
        contactPersonDuplicate: t("validation.contactPersonDuplicate"),
      }),
    [t],
  );

  const jobCategoryFromUrl = searchParams.get("job_category") ?? "";

  const {
    control,
    register,
    reset,
    setValue,
    getValues,
    setError,
    handleSubmit,
    formState: { errors },
  } = useForm<JobFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyJobFormDefaults(isEdit ? undefined : jobCategoryFromUrl),
  });
  const { fields, append, remove } = useFieldArray({ control, name: "job_meta_items" });

  const watchedCategory = useWatch({ control, name: "job_category" });
  const jobCategory = watchedCategory || jobCategoryFromUrl;
  const rawCategory = (jobCategory ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const isProjectJob = rawCategory === "projectjob";

  const selectedClient = useWatch({ control, name: "client" });
  const selectedProject = useWatch({ control, name: "project" });
  const jobMetaItems = useWatch({ control, name: "job_meta_items" }) ?? [];
  const usedJobItemIds = React.useMemo(
    () => jobMetaItems.map((row) => row?.item?.trim() ?? "").filter((id) => id.length > 0),
    [jobMetaItems],
  );

  const clientId = selectedClient && /^\d+$/.test(selectedClient) ? Number.parseInt(selectedClient, 10) : undefined;
  const projectId = selectedProject && /^\d+$/.test(selectedProject) ? Number.parseInt(selectedProject, 10) : undefined;
  const scopeTotal = React.useMemo(
    () =>
      jobMetaItems.reduce((sum, row) => {
        const qty = parseMoneyValue(row.quantity);
        const rate = parseMoneyValue(row.rate);
        return sum + qty * rate;
      }, 0),
    [jobMetaItems],
  );

  const groupLabelById = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const o of groupOptions) m.set(o.value, o.label);
    return m;
  }, [groupOptions]);

  const itemLabelById = React.useMemo(() => {
    const m = new Map<string, string>();
    for (const o of itemOptions) m.set(o.value, o.label);
    return m;
  }, [itemOptions]);

  const getFormDraft = React.useCallback(() => getValues(), [getValues]);
  const restoreFormDraft = React.useCallback(
    (draft: unknown) => {
      reset(draft as JobFormValues, { keepDefaultValues: false });
    },
    [reset],
  );

  const clientQuickCreate = useQuickCreate({
    kind: "client",
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });
  const projectQuickCreate = useQuickCreate({
    kind: "project",
    clientId,
    addDisabled: !clientId,
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });
  const siteQuickCreate = useQuickCreate({
    kind: "site",
    clientId,
    addDisabled: !clientId,
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });
  const contactQuickCreate = useQuickCreate({
    kind: "contact",
    clientId,
    addDisabled: !clientId,
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });
  const groupQuickCreate = useQuickCreate({
    kind: "group",
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });
  const itemQuickCreate = useQuickCreate({
    kind: "item",
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });

  const draftReturnTo = React.useMemo(() => {
    const qs = searchParams.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }, [pathname, searchParams]);

  const openFormsSettings = React.useCallback(() => {
    if (!isEdit) saveQuickCreateFormDraft(draftReturnTo, getFormDraft());
    router.push(buildPathWithStoredBack(routes.dashboard.settingsProjectForms, draftReturnTo));
  }, [router, isEdit, draftReturnTo, getFormDraft]);
  const openJobStatusSettings = React.useCallback(() => {
    if (!isEdit) saveQuickCreateFormDraft(draftReturnTo, getFormDraft());
    router.push(buildPathWithStoredBack(routes.dashboard.settingsJobStatus, draftReturnTo));
  }, [router, isEdit, draftReturnTo, getFormDraft]);

  const reloadClients = React.useCallback(async () => {
    try {
      const { items } = await fetchClientsPage(1, 20, { is_active: true, dropdown: true }, { silent: true });
      setClientOptions((prev) => {
        const incoming = clientsToSelectOptions(items);
        const selectedId = getValues("client")?.trim() ?? "";
        if (!selectedId) return incoming;
        if (incoming.some((opt) => opt.value === selectedId)) return incoming;
        const kept = prev.find((opt) => opt.value === selectedId);
        return kept ? [kept, ...incoming] : incoming;
      });
    } catch {
      if (!(getValues("client")?.trim())) setClientOptions([]);
    }
  }, [getValues]);

  const ensureClientInOptions = React.useCallback(async (id: number) => {
    const value = String(id);
    setClientOptions((prev) => {
      if (prev.some((opt) => opt.value === value)) return prev;
      return [...prev, { value, label: `#${id}` }];
    });
    try {
      const client = await fetchClient(id, { silent: true });
      const next = clientToSelectOption(client);
      setClientOptions((prev) => {
        const idx = prev.findIndex((opt) => opt.value === next.value);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = next;
          return copy;
        }
        return [next, ...prev];
      });
      return next.value;
    } catch {
      return value;
    }
  }, []);

  const contactFetchSeq = React.useRef(0);
  const reloadContacts = React.useCallback(async () => {
    const seq = ++contactFetchSeq.current;
    if (!clientId || clientId <= 0) {
      setContactOptions([]);
      return;
    }
    try {
      const { items } = await fetchContactsPage(1, 50, { client: clientId, is_active: true, dropdown: true });
      if (seq !== contactFetchSeq.current) return;
      setContactOptions(items.map((c) => ({ value: String(c.id), label: formatContactOptionLabel(c) })));
    } catch {
      if (seq === contactFetchSeq.current) setContactOptions([]);
    }
  }, [clientId]);

  React.useEffect(() => {
    let cancelled = false;
    if (!clientId || clientId <= 0) {
      setContactOptions([]);
      return;
    }
    void reloadContacts();
    return () => {
      cancelled = true;
    };
  }, [clientId, reloadContacts, catalogEpoch]);

  const ensureSiteInOptions = React.useCallback(async (id: number) => {
    const value = String(id);
    setSiteOptions((prev) => {
      if (prev.some((opt) => opt.value === value)) return prev;
      return [...prev, { value, label: `#${id}` }];
    });
    try {
      const site = await fetchSite(id);
      const next = {
        value: String(site.id),
        label: site.site_name?.trim() || `#${site.id}`,
      };
      setSiteOptions((prev) => {
        const idx = prev.findIndex((opt) => opt.value === next.value);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = next;
          return copy;
        }
        return [next, ...prev];
      });
      return next.value;
    } catch {
      return value;
    }
  }, []);

  const ensureProjectInOptions = React.useCallback(async (id: number) => {
    const value = String(id);
    setProjectOptions((prev) => {
      if (prev.some((opt) => opt.value === value)) return prev;
      return [...prev, { value, label: `Project #${id}` }];
    });
    try {
      const project = await fetchProject(id);
      const next = { value: String(project.id), label: project.name?.trim() || `Project #${project.id}` };
      setProjectOptions((prev) => {
        const idx = prev.findIndex((opt) => opt.value === next.value);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = next;
          return copy;
        }
        return [next, ...prev];
      });
      return next.value;
    } catch {
      return value;
    }
  }, []);

  const checklistFetchSeq = React.useRef(0);
  const fetchChecklistOptions = React.useCallback(async (searchTerm?: string) => {
    const seq = ++checklistFetchSeq.current;
    if (isProjectJob && !projectTypeId) {
      setChecklistOptions([]);
      if (!isEdit) {
        setValue("checklists", [], { shouldDirty: true });
      }
      return;
    }

    try {
      setChecklistLoading(true);
      const response = await fetchChecklistTypesPage(1, 20, { is_active: true,
        project_type: isProjectJob ? projectTypeId ?? undefined : undefined,
        search: searchTerm || undefined, dropdown: true });
      if (seq !== checklistFetchSeq.current) return;
      const next = response.items.map((item) => ({
        value: String(item.id),
        label: item.title ?? `Checklist #${item.id}`,
      }));
      setChecklistOptions((prev) => {
        if (isProjectJob) return next;
        const selected = new Set(
          (getValues("checklists") ?? []).map((id) => id.trim()).filter(Boolean),
        );
        const kept = prev.filter((opt) => selected.has(opt.value) && !next.some((row) => row.value === opt.value));
        return [...kept, ...next];
      });
    } catch {
      // Keep existing options
    } finally {
      if (seq === checklistFetchSeq.current) setChecklistLoading(false);
    }
  }, [isEdit, isProjectJob, projectTypeId, setValue, getValues]);

  const checklistTypeRef = React.useRef(projectTypeId);
  React.useEffect(() => {
    if (checklistTypeRef.current === projectTypeId) return;
    checklistTypeRef.current = projectTypeId;
    if (!isProjectJob) return;
    checklistFetchSeq.current += 1;
    setChecklistOptions([]);
  }, [projectTypeId, isProjectJob]);

  React.useEffect(() => {
    const timeout = setTimeout(() => {
      void fetchChecklistOptions(checklistSearch);
    }, 300);
    return () => clearTimeout(timeout);
  }, [checklistSearch, fetchChecklistOptions, catalogEpoch]);


  const projectFetchSeq = React.useRef(0);
  const reloadProjects = React.useCallback(async (searchTerm?: string) => {
    const seq = ++projectFetchSeq.current;
    if (!clientId || clientId <= 0) {
      setProjectOptions([]);
      return;
    }
    try {
      const { items } = await fetchProjectsPage(1, 20, { client: clientId,
        search: searchTerm || undefined, dropdown: true });
      if (seq !== projectFetchSeq.current) return;
      const next = items.map((p) => ({ value: String(p.id), label: p.name }));
      setProjectOptions((prev) => {
        const selectedId = getValues("project")?.trim() ?? "";
        if (selectedId && !next.some((opt) => opt.value === selectedId)) {
          const kept = prev.find((opt) => opt.value === selectedId);
          if (kept) return [kept, ...next];
        }
        return next;
      });
    } catch {
      // Ignore a stale response from the previous client.
    }
  }, [clientId, getValues]);

  React.useEffect(() => {
    const timeout = setTimeout(() => {
      void reloadProjects(projectSearch);
    }, 300);
    return () => clearTimeout(timeout);
  }, [projectSearch, reloadProjects, catalogEpoch]);

  const siteFetchSeq = React.useRef(0);
  const reloadSites = React.useCallback(async () => {
    const seq = ++siteFetchSeq.current;
    if (!clientId || clientId <= 0) {
      setSiteOptions([]);
      return;
    }
    try {
      const { items } = await fetchSitesPage(1, 20, { client: clientId, dropdown: true });
      if (seq !== siteFetchSeq.current) return;
      const incoming = items.map((s) => ({
        value: String(s.id),
        label: s.site_name?.trim() || `#${s.id}`,
      }));
      setSiteOptions((prev) => {
        const selectedId = getValues("site")?.trim() ?? "";
        if (!selectedId) return incoming;
        if (incoming.some((opt) => opt.value === selectedId)) return incoming;
        const kept = prev.find((opt) => opt.value === selectedId);
        return kept ? [kept, ...incoming] : incoming;
      });
    } catch {
      // Keep current options so quick-created site chips survive a failed reload.
      if (seq === siteFetchSeq.current && !(getValues("site")?.trim())) {
        setSiteOptions([]);
      }
    }
  }, [clientId, getValues]);

  const siteClientRef = React.useRef(clientId);
  React.useEffect(() => {
    if (siteClientRef.current === clientId) return;
    siteClientRef.current = clientId;
    if (isProjectJob) return;
    siteFetchSeq.current += 1;
    if (!getValues("site")?.trim()) setSiteOptions([]);
  }, [clientId, isProjectJob, getValues]);

  React.useEffect(() => {
    if (isProjectJob) return;
    void reloadSites();
  }, [clientId, reloadSites, isProjectJob, catalogEpoch]);

  const reloadForms = React.useCallback(async (searchTerm?: string) => {
    if (isProjectJob) return;
    try {
      setFormsLoading(true);
      const { items } = await fetchFormsPage(1, 20, { search: searchTerm || undefined, dropdown: true, is_published: true }, { silent: true });
      setFormOptions((prev) => {
        const currentSelected = new Set(getValues("forms") ?? []);
        const byValue = new Map<string, Option>();
        for (const opt of prev) {
          if (currentSelected.has(opt.value)) {
            byValue.set(opt.value, opt);
          }
        }
        for (const f of items) {
          if (f.is_published !== false) {
            byValue.set(String(f.id), { value: String(f.id), label: f.name });
          }
        }
        return Array.from(byValue.values());
      });
    } catch {
      // Keep existing options
    } finally {
      setFormsLoading(false);
    }
  }, [isProjectJob, getValues]);

  React.useEffect(() => {
    if (isProjectJob) return;
    const timeout = setTimeout(() => {
      void reloadForms(formSearch);
    }, 300);
    return () => clearTimeout(timeout);
  }, [formSearch, reloadForms, isProjectJob, catalogEpoch]);

  const reloadGroupsAndItems = React.useCallback(async () => {
    try {
      const [groups, items] = await Promise.all([fetchGroupsPage(1, 20, { dropdown: true }), fetchItemsPage(1, 20, { isActive: true, dropdown: true })]);
      setGroupOptions(groups.items.map((g) => ({ value: String(g.id), label: g.name })));
      setItemOptions(
        items.items.map((it) => ({
          value: String(it.id),
          label: it.name?.trim() || it.sku?.trim() || `#${it.id}`,
        })),
      );
      const prices = new Map<number, number>();
      const groupMap = new Map<number, number | null>();
      for (const it of items.items) {
        const raw = it.selling_price;
        const n = typeof raw === "number" ? raw : Number.parseFloat(String(raw ?? ""));
        if (Number.isFinite(n)) prices.set(it.id, n);
        groupMap.set(it.id, typeof it.group === "number" ? it.group : null);
      }
      setItemPriceById(prices);
      setItemGroupById(groupMap);
    } catch {
      setGroupOptions([]);
      setItemOptions([]);
      setItemPriceById(new Map());
      setItemGroupById(new Map());
    }
  }, []);

  useQuickCreateReturn({
    draftReturnTo,
    restoreFormDraft,
    persistFormDraft: !isEdit
      ? () => {
          const returnTo = draftReturnTo;
          if (returnTo) saveQuickCreateFormDraft(returnTo, getFormDraft());
        }
      : undefined,
    onReloadOptions: async () => {
      await reloadClients();
      await reloadProjects();
      await reloadSites();
      await reloadForms(formSearch);
      await reloadGroupsAndItems();
    },
    onApplySelect: async ({ selectTarget, selectId }) => {
      if (selectTarget === "client") {
        const previousClient = getValues("client")?.trim() ?? "";
        setValue("client", selectId, { shouldDirty: true, shouldValidate: true });
        if (previousClient && previousClient !== selectId) {
          setValue("project", "", { shouldDirty: true });
          setValue("site", "", { shouldDirty: true });
        }
        const id = Number.parseInt(selectId, 10);
        if (Number.isFinite(id) && id > 0) await ensureClientInOptions(id);
        return;
      }
      if (selectTarget === "project") {
        const previousProject = getValues("project")?.trim() ?? "";
        setValue("project", selectId, { shouldDirty: true, shouldValidate: true });
        if (previousProject && previousProject !== selectId) {
          setValue("site", "", { shouldDirty: true });
        }
        const id = Number.parseInt(selectId, 10);
        if (Number.isFinite(id) && id > 0) await ensureProjectInOptions(id);
        return;
      }
      if (selectTarget === "site") {
        setValue("site", selectId, { shouldDirty: true, shouldValidate: true });
        const id = Number.parseInt(selectId, 10);
        if (Number.isFinite(id) && id > 0) await ensureSiteInOptions(id);
        return;
      }
      if (selectTarget === "contact") {
        setContactsRefreshKey((k) => k + 1);
        const rowIndex = pendingContactRowRef.current;
        if (rowIndex != null) {
          setValue(`contacts.${rowIndex}.contact`, selectId, { shouldDirty: true, shouldValidate: true });
        } else {
          const current = getValues("contacts") ?? [];
          const emptyIdx = current.findIndex((r) => !r.contact?.trim());
          if (emptyIdx >= 0) {
            setValue(`contacts.${emptyIdx}.contact`, selectId, { shouldDirty: true, shouldValidate: true });
          } else {
            setValue("contacts", [...current, { title: "", contact: selectId }], {
              shouldDirty: true,
              shouldValidate: true,
            });
          }
        }
        pendingContactRowRef.current = null;
        return;
      }
      if (selectTarget === "group") {
        setValue("job_meta_items.0.group", selectId, { shouldDirty: true, shouldValidate: true });
        setGroupOptions((prev) => ensureCheckmarkOption(prev, selectId, `Catalogue #${selectId}`));
        try {
          const g = await fetchGroup(Number.parseInt(selectId, 10));
          const label = g.name?.trim() || `Catalogue #${g.id}`;
          setGroupOptions((prev) => ensureCheckmarkOption(prev, String(g.id), label));
          setValue("job_meta_items.0.group_name", label, { shouldDirty: true });
        } catch {
          setValue("job_meta_items.0.group_name", "", { shouldDirty: true });
        }
        return;
      }
      if (selectTarget === "item") {
        setItemOptions((prev) => ensureCheckmarkOption(prev, selectId, `Item #${selectId}`));
        const rows = getValues("job_meta_items") ?? [];
        const emptyIdx = rows.findIndex((row) => !(row.item ?? "").trim());
        const targetIdx = emptyIdx >= 0 ? emptyIdx : 0;
        setValue(`job_meta_items.${targetIdx}.item`, selectId, {
          shouldDirty: true,
          shouldValidate: true,
        });
        await reloadGroupsAndItems();
      }
    },
  });

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [statuses] = await Promise.all([
          fetchJobStatusesPage(1, 20, { dropdown: true }),
        ]);
        if (!cancelled) {
          setJobStatusOptions(statuses.items.map((s) => ({ value: String(s.id), label: s.status_name })));
          if (!isEdit && !getValues("job_status")?.trim()) {
            const defaultStatusId = resolveDefaultJobStatusId(statuses.items);
            if (defaultStatusId != null) {
              setValue("job_status", String(defaultStatusId), { shouldDirty: false });
            }
          }
        }
      } catch {
        if (!cancelled) {
          setJobStatusOptions([]);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isEdit, setValue, getValues, catalogEpoch]);

  React.useEffect(() => {
    void reloadClients();
    void reloadGroupsAndItems();
  }, [reloadClients, reloadGroupsAndItems, catalogEpoch]);

  const projectClientRef = React.useRef(selectedClient);
  React.useEffect(() => {
    if (projectClientRef.current === selectedClient) return;
    projectClientRef.current = selectedClient;
    projectFetchSeq.current += 1;
    if (!getValues("project")?.trim()) setProjectOptions([]);
  }, [selectedClient, getValues]);

  React.useEffect(() => {
    if (!selectedClient || !/^\d+$/.test(selectedClient)) {
      setProjectOptions([]);
      return;
    }
    void reloadProjects();
  }, [selectedClient, reloadProjects, catalogEpoch]);

  React.useEffect(() => {
    if (!selectedProject || !/^\d+$/.test(selectedProject)) {
      setProjectTypeId(null);
      if (isProjectJob && !isEdit) {
        setValue("checklists", [], { shouldDirty: true });
      }
      if (isProjectJob) {
        setSiteOptions([]);
      }
      return;
    }

    if (isProjectJob) {
      setProjectTypeId(null);
      if (!isEdit) {
        setValue("checklists", [], { shouldDirty: true });
      }
    }

    let cancelled = false;
    (async () => {
      try {
        const project = await fetchProject(Number.parseInt(selectedProject, 10));
        if (!cancelled) {
          setProjectTypeId(getProjectTypeId(project));
          if (isProjectJob) {
            const siteOpts: Option[] = [];
            if (Array.isArray(project.sites)) {
              for (const entry of project.sites) {
                if (typeof entry === "number" && Number.isFinite(entry) && entry > 0) {
                  siteOpts.push({ value: String(entry), label: `Site #${entry}` });
                } else if (entry && typeof entry === "object" && typeof entry.id === "number") {
                  const label = entry.site_name?.trim() || `Site #${entry.id}`;
                  siteOpts.push({ value: String(entry.id), label });
                }
              }
            }
            setSiteOptions(siteOpts);
          }
        }
      } catch {
        if (!cancelled) {
          setProjectTypeId(null);
          if (isProjectJob) {
            setSiteOptions([]);
          }
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isEdit, selectedProject, isProjectJob, setValue]);

  React.useEffect(() => {
    const groupIds = Array.from(
      new Set(
        jobMetaItems
          .map((row) => row.group.trim())
          .filter((raw) => /^\d+$/.test(raw))
          .map((raw) => Number.parseInt(raw, 10))
          .filter((id) => !groupItemIdsByGroupId.has(id)),
      ),
    );
    if (groupIds.length === 0) return;
    let cancelled = false;
    (async () => {
      const entries = await Promise.all(
        groupIds.map(async (groupId) => {
          try {
            const group = await fetchGroup(groupId);
            const ids = new Set<number>();
            for (const entry of group.items ?? []) {
              if (typeof entry.item === "number" && Number.isFinite(entry.item)) ids.add(entry.item);
            }
            return { groupId, ids };
          } catch {
            return { groupId, ids: new Set<number>() };
          }
        }),
      );
      if (cancelled) return;
      setGroupItemIdsByGroupId((prev) => {
        const next = new Map(prev);
        for (const { groupId, ids } of entries) next.set(groupId, ids);
        return next;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [groupItemIdsByGroupId, jobMetaItems]);

  React.useEffect(() => {
    jobMetaItems.forEach((row, index) => {
      const itemId = /^\d+$/.test(row.item) ? Number.parseInt(row.item, 10) : null;
      const selectedGroup = /^\d+$/.test(row.group) ? Number.parseInt(row.group, 10) : null;
      if (itemId == null) return;
      const itemGroup = itemGroupById.get(itemId) ?? null;
      if (selectedGroup != null && itemGroup != null && selectedGroup !== itemGroup) {
        setValue(`job_meta_items.${index}.item`, "", { shouldDirty: true });
        setValue(`job_meta_items.${index}.item_name`, "", { shouldDirty: true });
        setValue(`job_meta_items.${index}.rate`, "", { shouldDirty: true });
      }
    });
  }, [itemGroupById, jobMetaItems, setValue]);

  React.useEffect(() => {
    if (!isEdit || !jobId) return;
    let cancelled = false;
    (async () => {
      setLoadingExisting(true);
      setScreenError(null);
      try {
        const row = await fetchJob(jobId);
        if (!cancelled) {
          reset(jobToFormDefaults(row));
          const levels = extractJobLevelsFromJob(row);
          const fromPins = jobWasCreatedFromPins(row);
          const loadedCategoryNorm = (row.job_category ?? jobCategoryFromUrl ?? "")
            .toLowerCase()
            .replace(/[^a-z]/g, "");
          const isLoadedProjectJob = loadedCategoryNorm === "projectjob";
          setJobFromPins(fromPins);
          setInitialJobLevels(levels);
          setSelectedPinIds(
            isLoadedProjectJob || fromPins ? collectPinIdsFromJobLevels(levels) : new Set(),
          );
          setProjectLocations([]);
          if (row.project && typeof row.project === "object" && "id" in row.project && typeof row.project.id === "number") {
            const pId = String(row.project.id);
            const pName = (row.project as { name?: string }).name || `Project #${pId}`;
            setProjectOptions((prev) => {
              const byValue = new Map(prev.map((opt) => [opt.value, opt]));
              byValue.set(pId, { value: pId, label: pName });
              return Array.from(byValue.values());
            });
          }
          const assignedForms = jobFormSelectOptions(row.forms);
          if (assignedForms.length > 0) {
            setFormOptions((prev) => {
              const byValue = new Map(prev.map((opt) => [opt.value, opt]));
              for (const opt of assignedForms) byValue.set(opt.value, opt);
              return Array.from(byValue.values());
            });
          }
          const checklistEntries = jobChecklistEntries(row);
          if (checklistEntries.length > 0) {
            setChecklistOptions((prev) => {
              const byValue = new Map(prev.map((opt) => [opt.value, opt]));
              for (const c of checklistEntries) {
                if (c.id != null) {
                  byValue.set(String(c.id), { value: String(c.id), label: c.title ?? `Checklist #${c.id}` });
                }
              }
              return Array.from(byValue.values());
            });
          }
        }
      } catch {
        if (!cancelled) setScreenError(t("detailLoadError"));
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jobCategoryFromUrl, jobId, isEdit, reset, t]);

  async function submit(values: JobFormValues) {
    setSaving(true);
    try {
      if (isEdit && jobId) {
        const updatePayload: JobUpdatePayload = mapJobFormToPayload(values);
        if (jobFromPins || isProjectJob) {
          updatePayload.pin_ids = Array.from(selectedPinIds);
        }
        const saved = await updateJob(jobId, updatePayload);
        toastSuccess(t("updatedToast"));
        const jobCategory =
          jobCategoryFromUrl ||
          values.job_category?.trim() ||
          (typeof saved.job_category === "string" ? saved.job_category.trim() : "");
        const detailHref = buildEntityDetailHrefAfterSave(routes.dashboard.jobs, saved.id, listBack);
        router.replace(
          jobCategory ? mergeUrlQueryParam(detailHref, "job_category", jobCategory) : detailHref,
        );
        return;
      }

      const createPayload = mapJobFormToPayload(values);
      // Always carry the category from URL param when creating (form hidden field may have been wiped)
      if (!createPayload.job_category && jobCategoryFromUrl) {
        createPayload.job_category = jobCategoryFromUrl;
      }
      if (isProjectJob) {
        delete createPayload.job_meta;
        delete createPayload.forms;
      }
      if (selectedPinIds.size > 0) {
        createPayload.pin_ids = Array.from(selectedPinIds);
      }
      const saved = await createJob(createPayload);
      toastSuccess(t("createdToast"));
      const nextHref = hrefAfterEntityCreate({
        createdId: saved.id,
        selectTarget: searchParams.get(QUICK_CREATE_SELECT_TARGET_PARAM),
        backHref: listBack,
        listPath: routes.dashboard.jobs,
      });
      const jobCategory =
        jobCategoryFromUrl ||
        values.job_category?.trim() ||
        (typeof saved.job_category === "string" ? saved.job_category.trim() : "");
      router.replace(
        jobCategory && pathWithoutQueryAndHash(nextHref).startsWith(`${routes.dashboard.jobs}/`)
          ? mergeUrlQueryParam(nextHref, "job_category", jobCategory)
          : nextHref,
      );
    } catch (error) {
      reportFormSubmitApiError(error, setError, isEdit ? t("updateError") : t("createError"));
    } finally {
      setSaving(false);
    }
  }

  function itemOptionsForGroup(groupIdRaw: string): Option[] {
    if (!/^\d+$/.test(groupIdRaw)) return itemOptions;
    const gid = Number.parseInt(groupIdRaw, 10);
    const explicit = groupItemIdsByGroupId.get(gid);
    if (explicit && explicit.size > 0) {
      return itemOptions.filter((opt) => explicit.has(Number.parseInt(opt.value, 10)));
    }
    return itemOptions.filter((opt) => (itemGroupById.get(Number.parseInt(opt.value, 10)) ?? null) === gid);
  }

  return (
    <div className="pb-12">
      <DetailPageHeader
        title={isEdit ? t("page.editTitle") : t("page.createTitle")}
        backHref={listBack}
        backAriaLabel={t("detail.backAria")}
        subtitle={isEdit ? t("page.editSubtitle") : t("page.createSubtitle")}
        actions={
          <div className="flex items-center gap-2">
            <AppButton type="button" variant="secondary" size="sm" disabled={saving} onClick={() => router.push(listBack)}>
              {t("modal.cancel")}
            </AppButton>
            <AppButton type="submit" form="job-upsert-screen-form" variant="primary" size="sm" loading={saving}>
              {isEdit ? t("modal.saveChanges") : t("modal.save")}
            </AppButton>
          </div>
        }
      />

      <SurfaceShell className={dashboardPageSurfaceClassName()}>
        {loadingExisting ? (
          <div className="space-y-3 p-4 sm:p-6">
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : screenError ? (
          <p className="p-6 text-sm text-red-600 dark:text-red-400">{screenError}</p>
        ) : (
          <form id="job-upsert-screen-form" className="space-y-8 p-4 sm:p-6" noValidate onSubmit={handleSubmit(submit)}>
            <section className="space-y-6">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sections.basic")}
              </h2>
              {/* <FieldGroup label={t("fields.title")} htmlFor="job-title" required>
                <input
                  id="job-title"
                  aria-invalid={errors.title ? true : undefined}
                  className={cn(surfaceInputClassName, errors.title && "border-red-500")}
                  disabled={saving}
                  {...register("title")}
                />
                <FieldErrorText>{errors.title?.message}</FieldErrorText>
              </FieldGroup> */}
              <FieldGroup label={t("fields.description")} htmlFor="job-description">
                <textarea
                  id="job-description"
                  rows={4}
                  className={cn(surfaceTextareaClassName, "min-h-[100px] overflow-y-auto [field-sizing:fixed]")}
                  disabled={saving}
                  maxLength={FIELD_MAX_LENGTH.DESCRIPTION}
                  {...register("description", rhfRegisterOptions("description"))}
                />
              </FieldGroup>


            </section>

            <section className="space-y-6">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sections.relations")}
              </h2>
              <FormFieldRow cols="2">
                <Controller
                  control={control}
                  name="client"
                  render={({ field }) => (
                    <FieldGroup label={t("fields.client")} htmlFor="job-client" required>
                      <CheckmarkSelect
                        id="job-client"
                        options={clientOptions}
                        value={field.value}
                        onChange={(v) => {
                          field.onChange(v);
                          setValue("project", "");
                          setValue("site", "");
                          setValue("contact_person", "");
                        }}
                        emptyLabel={t("placeholders.client")}
                        disabled={saving}
                        invalid={!!errors.client}
                        listLabel={t("fields.client")}
                        portaled
                        searchable
                        onAdd={clientQuickCreate.onAdd}
                        addAriaLabel={clientQuickCreate.addAriaLabel}
                      />
                      <FieldErrorText>{errors.client?.message}</FieldErrorText>
                    </FieldGroup>
                  )}
                />
                {isProjectJob ? (
                  <Controller
                    control={control}
                    name="project"
                    render={({ field }) => (
                      <FieldGroup label={t("fields.project")} htmlFor="job-project">
                        <CheckmarkSelect
                          id="job-project"
                          options={projectOptions}
                          value={field.value}
                          onChange={(v) => {
                            field.onChange(v);
                            setValue("site", "");
                            setValue("checklists", [], { shouldDirty: true });
                          }}
                          emptyLabel={t("placeholders.project")}
                          disabled={saving || !clientId}
                          invalid={!!errors.project}
                          listLabel={t("fields.project")}
                          portaled
                          searchable
                          onSearchChange={setProjectSearch}
                          onAdd={projectQuickCreate.onAdd}
                          addAriaLabel={projectQuickCreate.addAriaLabel}
                        />
                        <FieldErrorText>{errors.project?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />
                ) : (
                  <Controller
                    control={control}
                    name="site"
                    render={({ field }) => (
                      <FieldGroup label={t("fields.site")} htmlFor="job-site">
                        <CheckmarkSelect
                          id="job-site"
                          options={siteOptions}
                          value={field.value}
                          onChange={field.onChange}
                          emptyLabel={t("placeholders.site")}
                          disabled={saving || !clientId}
                          invalid={!!errors.site}
                          listLabel={t("fields.site")}
                          portaled
                          searchable
                          onAdd={siteQuickCreate.onAdd}
                          addAriaLabel={siteQuickCreate.addAriaLabel}
                        />
                        <FieldErrorText>{errors.site?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />
                )}
              </FormFieldRow>

              {!isProjectJob && (
                <FormFieldRow cols="2">
                  <Controller
                    control={control}
                    name="job_status"
                    render={({ field }) => (
                      <FieldGroup label={t("fields.jobStatus")} htmlFor="job-status">
                        <CheckmarkSelect
                          id="job-status"
                          options={jobStatusOptions}
                          value={field.value}
                          onChange={field.onChange}
                          emptyLabel={t("placeholders.jobStatus")}
                          disabled={saving || jobStatusOptions.length === 0}
                          invalid={!!errors.job_status}
                          listLabel={t("fields.jobStatus")}
                          portaled
                          searchable
                          onAdd={openJobStatusSettings}
                          addAriaLabel="Create job status"
                          addLabel="Create"
                        />
                        <FieldErrorText>{errors.job_status?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />
                </FormFieldRow>
              )}

              {isProjectJob ? (
                <FormFieldRow cols="2">
                  <Controller
                    control={control}
                    name="site"
                    render={({ field }) => (
                      <FieldGroup label={t("fields.site")} htmlFor="job-site">
                        <CheckmarkSelect
                          id="job-site"
                          options={siteOptions}
                          value={field.value}
                          onChange={field.onChange}
                          emptyLabel={t("placeholders.site")}
                          disabled={saving || !selectedProject}
                          invalid={!!errors.site}
                          listLabel={t("fields.site")}
                          portaled
                          searchable
                          onAdd={siteQuickCreate.onAdd}
                          addAriaLabel={siteQuickCreate.addAriaLabel}
                        />
                        <FieldErrorText>{errors.site?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />
                  <Controller
                    control={control}
                    name="job_status"
                    render={({ field }) => (
                      <FieldGroup label={t("fields.jobStatus")} htmlFor="job-status">
                        <CheckmarkSelect
                          id="job-status"
                          options={jobStatusOptions}
                          value={field.value}
                          onChange={field.onChange}
                          emptyLabel={t("placeholders.jobStatus")}
                          disabled={saving || jobStatusOptions.length === 0}
                          invalid={!!errors.job_status}
                          listLabel={t("fields.jobStatus")}
                          portaled
                          searchable
                          onAdd={openJobStatusSettings}
                          addAriaLabel="Create job status"
                          addLabel="Create"
                        />
                        <FieldErrorText>{errors.job_status?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />
                </FormFieldRow>
              ) : null}

              {!isProjectJob && (
                <FormFieldRow cols="1">
                  <Controller
                    control={control}
                    name="forms"
                    render={({ field }) => (
                      <div>
                        <FieldGroup label={t("fields.forms")} htmlFor="job-forms">
                          <MultiCheckSelect
                            id="job-forms"
                            options={formOptions}
                            values={field.value ?? []}
                            onChange={(next) => field.onChange(next)}
                            placeholder={t("fields.forms")}
                            disabled={saving}
                            invalid={!!errors.forms}
                            listLabel={t("fields.forms")}
                            portaled
                            searchable
                            onSearchChange={setFormSearch}
                            onAdd={openFormsSettings}
                            addAriaLabel={t("placeholders.addForm")}
                            addLabel={t("placeholders.addForm")}
                          />
                        </FieldGroup>
                      </div>
                    )}
                  />
                </FormFieldRow>
              )}

              {isProjectJob ? (
                <FormFieldRow cols="2">
                  <Controller
                    control={control}
                    name="checklists"
                    render={({ field }) => (
                      <FieldGroup required label={t("fields.checklists")} htmlFor="job-checklists">
                        <MultiCheckSelect
                          id="job-checklists"
                          options={checklistOptions}
                          values={field.value ?? []}
                          onChange={(next) => field.onChange(next)}
                          onSearchChange={setChecklistSearch}
                          placeholder={t("fields.selectCheckList")}
                          disabled={saving || checklistLoading || !projectTypeId}
                          invalid={!!errors.checklists}
                          listLabel={t("fields.checklists")}
                          portaled
                          searchable
                        />
                        <FieldErrorText>{errors.checklists?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />
                </FormFieldRow>
              ) : (
                <FormFieldRow cols="2">
                  <Controller
                    control={control}
                    name="job_status"
                    render={({ field }) => (
                      <FieldGroup label={t("fields.jobStatus")} htmlFor="job-status">
                        <CheckmarkSelect
                          id="job-status"
                          options={jobStatusOptions}
                          value={field.value}
                          onChange={field.onChange}
                          emptyLabel={t("placeholders.jobStatus")}
                          disabled={saving || jobStatusOptions.length === 0}
                          invalid={!!errors.job_status}
                          listLabel={t("fields.jobStatus")}
                          portaled
                          searchable
                          onAdd={openJobStatusSettings}
                          addAriaLabel="Create job status"
                          addLabel="Create"
                        />
                        <FieldErrorText>{errors.job_status?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />

                  <Controller
                    control={control}
                    name="checklists"
                    render={({ field }) => (
                      <FieldGroup required label={t("fields.checklists")} htmlFor="job-checklists">
                        <MultiCheckSelect
                          id="job-checklists"
                          options={checklistOptions}
                          values={field.value ?? []}
                          onChange={(next) => field.onChange(next)}
                          onSearchChange={setChecklistSearch}
                          placeholder={t("fields.selectCheckList")}
                          disabled={saving || checklistLoading}
                          invalid={!!errors.checklists}
                          listLabel={t("fields.checklists")}
                          portaled
                          searchable
                        />
                        <FieldErrorText>{errors.checklists?.message}</FieldErrorText>
                      </FieldGroup>
                    )}
                  />
                </FormFieldRow>
              )}
            </section>

            {!isProjectJob && (
              <section className="space-y-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {t("sections.jobMeta")}
                  </h2>
                  <AppButton
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={saving}
                    onClick={() =>
                      append({
                        group: "",
                        group_name: "",
                        item: "",
                        item_name: "",
                        quantity: "1",
                        rate: "",
                      })
                    }
                  >
                    <Plus className="size-4" aria-hidden />
                    {t("lineItems.addItem")}
                  </AppButton>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full min-w-[720px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-900/60">
                        <th className="px-3 py-2">{tGroups("title")}</th>
                        <th className="px-3 py-2">
                          {tItems("title")}
                          <RequiredMark alwaysVisible />
                        </th>
                        <th className="px-3 py-2">{t("lineItems.qty")}</th>
                        <th className="px-3 py-2">{t("lineItems.rate")}</th>
                        <th className="px-3 py-2">{t("lineItems.amount")}</th>
                        <th className="px-3 py-2 w-12" />
                      </tr>
                    </thead>
                    <tbody>
                      {fields.map((field, index) => {
                        const row = jobMetaItems[index];
                        const qty = parseMoneyValue(row?.quantity);
                        const rate = parseMoneyValue(row?.rate);
                        const amount = qty * rate;
                        const filteredItems = checkmarkOptionsExcludingUsed(
                          ensureCheckmarkOption(
                            itemOptionsForGroup(row?.group ?? ""),
                            row?.item ?? "",
                            row?.item_name,
                          ),
                          usedJobItemIds,
                          row?.item ?? "",
                        );
                        return (
                          <tr key={field.id} className="border-b border-slate-100 dark:border-slate-800">
                            <td className="px-3 py-2 align-top">
                              <Controller
                                control={control}
                                name={`job_meta_items.${index}.group`}
                                render={({ field: groupField }) => (
                                  <CheckmarkSelect
                                    options={groupOptions}
                                    value={groupField.value}
                                    fallbackLabel={row?.group_name}
                                    onChange={(v) => {
                                      groupField.onChange(v);
                                      setValue(`job_meta_items.${index}.group_name`, v ? (groupLabelById.get(v) ?? "") : "", {
                                        shouldDirty: true,
                                      });
                                      setValue(`job_meta_items.${index}.item`, "", { shouldDirty: true });
                                      setValue(`job_meta_items.${index}.item_name`, "", { shouldDirty: true });
                                      setValue(`job_meta_items.${index}.rate`, "", { shouldDirty: true });
                                    }}
                                    emptyLabel={t("placeholders.plotGroup")}
                                    disabled={saving}
                                    portaled
                                    searchable
                                    size="sm"
                                    clearable
                                    className="h-8"
                                    onAdd={groupQuickCreate.onAdd}
                                    addAriaLabel={groupQuickCreate.addAriaLabel}
                                  />
                                )}
                              />
                            </td>
                            <td className="px-3 py-2 align-top">
                              <div className="space-y-2">
                                <Controller
                                  control={control}
                                  name={`job_meta_items.${index}.item`}
                                  render={({ field: itemField }) => (
                                    <CheckmarkSelect
                                      options={filteredItems}
                                      value={itemField.value}
                                      fallbackLabel={row?.item_name}
                                      invalid={!!errors.job_meta_items?.[index]?.item}
                                      onChange={(v) => {
                                        itemField.onChange(v);
                                        setValue(
                                          `job_meta_items.${index}.item_name`,
                                          v ? (itemLabelById.get(v) ?? "") : "",
                                          { shouldDirty: true },
                                        );
                                        if (v && /^\d+$/.test(v)) {
                                          const itemId = Number.parseInt(v, 10);
                                          const price = itemPriceById.get(itemId);
                                          const linkedGroupId = itemGroupById.get(itemId);
                                          if (linkedGroupId != null && linkedGroupId > 0) {
                                            const groupKey = String(linkedGroupId);
                                            setValue(`job_meta_items.${index}.group`, groupKey, {
                                              shouldDirty: true,
                                            });
                                            setValue(
                                              `job_meta_items.${index}.group_name`,
                                              groupLabelById.get(groupKey) ?? "",
                                              { shouldDirty: true },
                                            );
                                          }
                                          const currentQty = parseMoneyValue(jobMetaItems[index]?.quantity);
                                          if (!Number.isFinite(currentQty) || currentQty <= 0) {
                                            setValue(`job_meta_items.${index}.quantity`, "1", {
                                              shouldDirty: true,
                                            });
                                          }
                                          if (price != null && Number.isFinite(price)) {
                                            setValue(`job_meta_items.${index}.rate`, String(price), {
                                              shouldDirty: true,
                                            });
                                          }
                                        }
                                      }}
                                      emptyLabel={t("placeholders.compositeItem")}
                                      disabled={saving}
                                      portaled
                                      searchable
                                      size="sm"
                                      className="h-8"
                                      onAdd={itemQuickCreate.onAdd}
                                      addAriaLabel={itemQuickCreate.addAriaLabel}
                                    />
                                  )}
                                />
                                <FieldErrorText>{errors.job_meta_items?.[index]?.item?.message}</FieldErrorText>
                              </div>
                            </td>
                            <td className="px-3 py-2 align-top">
                              <NumericInput
                                size="sm"
                                integer
                                value={row?.quantity ?? ""}
                                invalid={Boolean(errors.job_meta_items?.[index]?.quantity)}
                                disabled={saving}
                                onChange={(next) =>
                                  setValue(`job_meta_items.${index}.quantity`, next, {
                                    shouldDirty: true,
                                    shouldValidate: true,
                                  })
                                }
                              />
                              <FieldErrorText>{errors.job_meta_items?.[index]?.quantity?.message}</FieldErrorText>
                            </td>
                            <td className="px-3 py-2 align-top">
                              <input type="hidden" {...register(`job_meta_items.${index}.rate`)} />
                              <MoneyInput
                                size="sm"
                                readOnly
                                tabIndex={-1}
                                aria-readonly
                                value={row?.rate ?? ""}
                              />
                            </td>
                            <td className="px-3 py-2 align-middle">
                              <div className="flex h-8 items-center tabular-nums font-medium">
                                {formatMoneyDisplay(amount, locale)}
                              </div>
                            </td>
                            <td className="px-3 py-2 align-top">
                              <AppButton
                                type="button"
                                variant="ghost"
                                size="sm"
                                disabled={saving || fields.length <= 1}
                                onClick={() => remove(index)}
                                aria-label={t("lineItems.remove")}
                              >
                                <Trash2 className="size-4 text-red-600" aria-hidden />
                              </AppButton>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="ml-auto max-w-xs rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{t("fields.scopeTotal")}</span>
                    <span className="text-xl font-bold tabular-nums">{formatMoneyDisplay(scopeTotal, locale)}</span>
                  </div>
                </div>
              </section>
            )}

            {(isEdit && jobFromPins && projectId) || (isProjectJob && projectId) ? (
              <section className="space-y-4">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t("sections.levels")}
                </h2>
                <JobFormLevelsSection
                  projectId={projectId}
                  initialJobLevels={initialJobLevels}
                  selectedPinIds={selectedPinIds}
                  onSelectedPinIdsChange={setSelectedPinIds}
                  onLocationsChange={handleProjectLocationsChange}
                  disabled={saving}
                  includeConvertedPins={isEdit && isProjectJob}
                />
              </section>
            ) : null}

            <JobContactPersonsFields
              control={control}
              setValue={setValue}
              errors={errors}
              disabled={saving}
              pendingContactRowRef={pendingContactRowRef}
              contactsRefreshKey={contactsRefreshKey}
              getFormDraft={!isEdit ? getFormDraft : undefined}
            />
          </form>
        )}
      </SurfaceShell>
    </div>
  );
}
