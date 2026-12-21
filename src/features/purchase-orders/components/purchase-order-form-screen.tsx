"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useFormBackUrl } from "@/shared/hooks/use-entity-detail-back";
import { fetchContactsPage } from "@/features/contacts/api/contact.api";
import { formatContactOptionLabel } from "@/features/contacts/utils/contact-name.util";
import { fetchGroup, fetchGroupsPage } from "@/features/groups/api/group.api";
import {
  createPurchaseOrder,
  fetchPurchaseOrder,
  updatePurchaseOrder,
} from "@/features/purchase-orders/api/purchase-order.api";
import {
  createPurchaseOrderFormSchema,
  type PurchaseOrderFormValues,
} from "@/features/purchase-orders/schemas/purchase-order-form-schema";
import {
  computeFormSubtotal,
  emptyPurchaseOrderFormDefaults,
  emptyPurchaseOrderLineItem,
  mapPurchaseOrderFormToPayload,
  purchaseOrderToFormDefaults,
} from "@/features/purchase-orders/utils/purchase-order-form-map";
import { computeLineAmount, formatMoneyDisplay, parseMoneyValue } from "@/features/invoices/utils/invoice-money.util";
import { fetchVendorApprovedQuotations, fetchVendorsPage } from "@/features/vendors/api/vendor.api";
import { fetchProjectApprovedVendorQuotations, fetchProjectsPage } from "@/features/projects/api/project.api";
import {
  parseApprovedVendorQuotations,
  parseVendorApprovedQuotations,
} from "@/features/purchase-orders/utils/purchase-order-approved-quotations.util";
import { EntityAddressesFields } from "@/shared/components/form/entity-addresses-fields";
import { cn } from "@/core/utils/http.util";
import { toastError, toastSuccess } from "@/shared/feedback/app-toast";
import { reportFormSubmitApiError } from "@/shared/form/report-form-api-error.util";
import { FIELD_MAX_LENGTH, rhfRegisterOptions } from "@/shared/form";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import { routes } from "@/shared/config/routes";
import { useQuickCreate } from "@/shared/hooks/use-quick-create";
import { useQuickCreateReturn } from "@/shared/hooks/use-quick-create-return";
import { buildEntityDetailHrefAfterSave, sanitizeInternalListBack } from "@/shared/utils/detail-from-list.util";
import {
  AppButton,
  CheckmarkSelect,
  FieldErrorText,
  FieldGroup,
  FormFieldRow,
  MoneyInput,
  NumericInput,
  RequiredMark,
  SurfaceDateInput,
  SurfaceShell,
  surfaceInputClassName,
  surfaceTextareaClassName,
  dashboardPageSurfaceClassName,
} from "@/shared/ui";

type Props = {
  mode: "create" | "edit";
  purchaseOrderId?: number;
};

type Option = { value: string; label: string };

export function PurchaseOrderFormScreen({ mode, purchaseOrderId }: Props) {
  const t = useTranslations("Dashboard.purchaseOrders");
  const tGroups = useTranslations("Dashboard.groups");
  const tItems = useTranslations("Dashboard.items");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const safeBack = useFormBackUrl("purchase-orders", routes.dashboard.purchaseOrders);
  const purchaseOrdersListHref = React.useMemo(() => {
    const needle = routes.dashboard.purchaseOrders;
    const i = pathname.indexOf(needle);
    return i >= 0 ? pathname.slice(0, i + needle.length) : needle;
  }, [pathname]);
  const listBack = safeBack ?? purchaseOrdersListHref;
  const isEdit = mode === "edit";

  const [saving, setSaving] = React.useState(false);
  const [loadingExisting, setLoadingExisting] = React.useState(isEdit);
  const [screenError, setScreenError] = React.useState<string | null>(null);
  const [vendorOptions, setVendorOptions] = React.useState<Option[]>([]);
  const [contactOptions, setContactOptions] = React.useState<Option[]>([]);
  const [projectOptions, setProjectOptions] = React.useState<Option[]>([]);
  const [groupOptions, setGroupOptions] = React.useState<Option[]>([]);
  const [itemOptions, setItemOptions] = React.useState<Option[]>([]);
  const [itemPriceById, setItemPriceById] = React.useState<Map<number, number>>(new Map());
  const [itemGroupById, setItemGroupById] = React.useState<Map<number, number | null>>(new Map());
  const [groupItemIdsByGroupId, setGroupItemIdsByGroupId] = React.useState<Map<number, Set<number>>>(new Map());
  const schema = React.useMemo(
    () =>
      createPurchaseOrderFormSchema({
        vendor: t("validation.vendor"),
        lineDescription: t("validation.lineDescription"),
        lineQuantity: t("validation.lineQuantity"),
        addressLine1: t("validation.addressLine1"),
        country: t("validation.country"),
        state: t("validation.state"),
        city: t("validation.city"),
        pincode: t("validation.pincode"),
        addressType: t("validation.addressType"),
        addressesMin: t("validation.addressesMin"),
      }),
    [t],
  );

  const {
    control,
    register,
    reset,
    setValue,
    getValues,
    clearErrors,
    setError,
    handleSubmit,
    formState: { errors },
  } = useForm<PurchaseOrderFormValues>({
    resolver: zodResolver(schema),
    defaultValues: emptyPurchaseOrderFormDefaults(),
  });

  const { fields, append, remove } = useFieldArray({ control, name: "line_items" });
  const selectedVendor = useWatch({ control, name: "vendor" });
  const selectedProject = useWatch({ control, name: "project" });
  const lineItems = useWatch({ control, name: "line_items" }) ?? [];
  const prevVendorForItemsRef = React.useRef<string | null>(null);

  const vendorId =
    selectedVendor && /^\d+$/.test(selectedVendor) ? Number.parseInt(selectedVendor, 10) : undefined;
  const projectId =
    selectedProject && /^\d+$/.test(selectedProject) ? Number.parseInt(selectedProject, 10) : undefined;
  const getFormDraft = React.useCallback(() => getValues(), [getValues]);
  const restoreFormDraft = React.useCallback(
    (draft: unknown) => {
      reset(draft as PurchaseOrderFormValues, { keepDefaultValues: false });
    },
    [reset],
  );
  const groupQuickCreate = useQuickCreate({ kind: "group", getFormDraft: !isEdit ? getFormDraft : undefined });
  const vendorQuickCreate = useQuickCreate({ kind: "vendor", getFormDraft: !isEdit ? getFormDraft : undefined });
  const contactQuickCreate = useQuickCreate({
    kind: "contact",
    vendorId,
    contactType: "vendor",
    getFormDraft: !isEdit ? getFormDraft : undefined,
  });
  const projectQuickCreate = useQuickCreate({ kind: "project", getFormDraft: !isEdit ? getFormDraft : undefined });

  const subtotal = React.useMemo(() => computeFormSubtotal(lineItems), [lineItems]);
  const totalBalance = subtotal;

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

  const paymentTermOptions = React.useMemo(
    () => [
      { value: "net_7", label: t("paymentTerms.net7") },
      { value: "net_45", label: t("paymentTerms.net45") },
      { value: "net_30", label: t("paymentTerms.net30") },
      { value: "net_15", label: t("paymentTerms.net15") },
      { value: "due_on_receipt", label: t("paymentTerms.dueOnReceipt") },
    ],
    [t],
  );

  useQuickCreateReturn({
    restoreFormDraft: !isEdit ? restoreFormDraft : undefined,
    onReloadOptions: async () => {
      try {
        const [projects, groups, contacts] = await Promise.all([
          fetchProjectsPage(1, 20, { is_active: true, dropdown: true }),
          fetchGroupsPage(1, 20, { dropdown: true }),
          vendorId
            ? fetchContactsPage(1, 20, {
                vendor: vendorId,
                contact_type: "vendor",
                is_active: true,
                dropdown: true,
              })
            : Promise.resolve({ items: [] as Awaited<ReturnType<typeof fetchContactsPage>>["items"] }),
        ]);
        setProjectOptions(projects.items.map((p) => ({ value: String(p.id), label: p.name })));
        setGroupOptions(groups.items.map((g) => ({ value: String(g.id), label: g.name })));
        setContactOptions(
          contacts.items.map((c) => ({
            value: String(c.id),
            label: formatContactOptionLabel(c),
          })),
        );

        if (projectId && projectId > 0) {
          const raw = await fetchProjectApprovedVendorQuotations(projectId);
          const vendors = parseApprovedVendorQuotations(raw);
          setVendorOptions(
            vendors.map((v) => ({
              value: String(v.id),
              label: v.name?.trim() || `Supplier #${v.id}`,
            })),
          );
        } else {
          const vendors = await fetchVendorsPage(1, 20, { is_active: true, dropdown: true });
          setVendorOptions(
            vendors.items.map((v) => ({
              value: String(v.id),
              label: v.name?.trim() || `Supplier #${v.id}`,
            })),
          );
        }

        if (vendorId && vendorId > 0) {
          const raw = await fetchVendorApprovedQuotations(vendorId);
          applyApprovedItemOptions(parseVendorApprovedQuotations(raw));
        }
      } catch {
        setVendorOptions([]);
        setProjectOptions([]);
        setGroupOptions([]);
        setItemOptions([]);
      }
    },
    onApplySelect: ({ selectTarget, selectId }) => {
      if (selectTarget === "vendor" || selectTarget === "client") {
        setValue("vendor", selectId, { shouldDirty: true, shouldValidate: true });
        setValue("contact", "", { shouldDirty: true });
        return;
      }
      if (selectTarget === "contact") {
        setValue("contact", selectId, { shouldDirty: true, shouldValidate: true });
        return;
      }
      if (selectTarget === "project") {
        setValue("project", selectId, { shouldDirty: true, shouldValidate: true });
        return;
      }
      if (selectTarget === "group") {
        setValue("line_items.0.group", selectId, { shouldDirty: true, shouldValidate: true });
        void fetchGroup(Number.parseInt(selectId, 10))
          .then((g) => {
            setValue("line_items.0.group_name", g.name?.trim() ?? "", { shouldDirty: true });
          })
          .catch(() => {
            setValue("line_items.0.group_name", "", { shouldDirty: true });
          });
      }
    },
  });

  function applyApprovedItemOptions(
    items: ReturnType<typeof parseVendorApprovedQuotations>,
  ) {
    const prices = new Map<number, number>();
    const groupMap = new Map<number, number | null>();
    const groupExtras: Option[] = [];
    const seenGroups = new Set<number>();
    setItemOptions(
      items.map((it) => {
        if (it.rate != null && Number.isFinite(it.rate)) prices.set(it.id, it.rate);
        groupMap.set(it.id, it.groupId);
        if (it.groupId != null && it.groupId > 0 && !seenGroups.has(it.groupId)) {
          seenGroups.add(it.groupId);
          groupExtras.push({
            value: String(it.groupId),
            label: it.groupName || `Catalogue #${it.groupId}`,
          });
        }
        return { value: String(it.id), label: it.name };
      }),
    );
    setItemPriceById(prices);
    setItemGroupById(groupMap);
    if (groupExtras.length > 0) {
      setGroupOptions((prev) => {
        const map = new Map(prev.map((o) => [o.value, o]));
        for (const g of groupExtras) {
          if (!map.has(g.value)) map.set(g.value, g);
        }
        return Array.from(map.values());
      });
    }
  }

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [projects, groups] = await Promise.all([
          fetchProjectsPage(1, 20, { is_active: true, dropdown: true }),
          fetchGroupsPage(1, 20, { dropdown: true }),
        ]);
        if (!cancelled) {
          setProjectOptions(projects.items.map((p) => ({ value: String(p.id), label: p.name })));
          setGroupOptions(groups.items.map((g) => ({ value: String(g.id), label: g.name })));
        }
      } catch {
        if (!cancelled) {
          setProjectOptions([]);
          setGroupOptions([]);
        }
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
        if (projectId && projectId > 0) {
          const raw = await fetchProjectApprovedVendorQuotations(projectId);
          if (cancelled) return;
          const vendors = parseApprovedVendorQuotations(raw);
          setVendorOptions(
            vendors.map((v) => ({
              value: String(v.id),
              label: v.name?.trim() || `Supplier #${v.id}`,
            })),
          );
          const currentVendor = getValues("vendor");
          if (currentVendor && !vendors.some((v) => String(v.id) === currentVendor)) {
            setValue("vendor", "", { shouldDirty: true });
            setValue("contact", "", { shouldDirty: true });
          }
        } else {
          const vendors = await fetchVendorsPage(1, 20, { is_active: true, dropdown: true });
          if (cancelled) return;
          setVendorOptions(
            vendors.items.map((v) => ({
              value: String(v.id),
              label: v.name?.trim() || `Supplier #${v.id}`,
            })),
          );
        }
      } catch {
        if (!cancelled) setVendorOptions([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, getValues, setValue]);

  React.useEffect(() => {
    if (!vendorId || vendorId <= 0) {
      setContactOptions([]);
      setItemOptions([]);
      setItemPriceById(new Map());
      setItemGroupById(new Map());
      prevVendorForItemsRef.current = null;
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [{ items: contacts }, approvedRaw] = await Promise.all([
          fetchContactsPage(1, 20, {
            vendor: vendorId,
            contact_type: "vendor",
            is_active: true,
            dropdown: true,
          }),
          fetchVendorApprovedQuotations(vendorId),
        ]);
        if (cancelled) return;
        setContactOptions(
          contacts.map((c) => ({
            value: String(c.id),
            label: formatContactOptionLabel(c),
          })),
        );
        const approvedItems = parseVendorApprovedQuotations(approvedRaw);
        applyApprovedItemOptions(approvedItems);

        const vendorKey = String(vendorId);
        const prevVendor = prevVendorForItemsRef.current;
        prevVendorForItemsRef.current = vendorKey;
        if (prevVendor != null && prevVendor !== vendorKey) {
          setValue("line_items", [emptyPurchaseOrderLineItem()], { shouldDirty: true });
        } else {
          const allowed = new Set(approvedItems.map((it) => String(it.id)));
          const lines = getValues("line_items");
          let changed = false;
          const next = lines.map((row) => {
            if (row.item && allowed.size > 0 && !allowed.has(row.item)) {
              changed = true;
              return { ...row, item: "", item_name: "", rate: "" };
            }
            return row;
          });
          if (changed) setValue("line_items", next, { shouldDirty: true });
        }
      } catch {
        if (!cancelled) {
          setContactOptions([]);
          setItemOptions([]);
          setItemPriceById(new Map());
          setItemGroupById(new Map());
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [vendorId, getValues, setValue]);

  React.useEffect(() => {
    const groupIds = Array.from(
      new Set(
        lineItems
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
  }, [groupItemIdsByGroupId, lineItems]);

  React.useEffect(() => {
    lineItems.forEach((row, index) => {
      const itemId = /^\d+$/.test(row.item) ? Number.parseInt(row.item, 10) : null;
      const selectedGroup = /^\d+$/.test(row.group) ? Number.parseInt(row.group, 10) : null;
      if (itemId == null) return;
      const itemGroup = itemGroupById.get(itemId) ?? null;
      if (selectedGroup != null && itemGroup != null && selectedGroup !== itemGroup) {
        setValue(`line_items.${index}.item`, "", { shouldDirty: true });
        setValue(`line_items.${index}.item_name`, "", { shouldDirty: true });
        setValue(`line_items.${index}.rate`, "", { shouldDirty: true });
      }
    });
  }, [itemGroupById, lineItems, setValue]);

  React.useEffect(() => {
    if (!isEdit || !purchaseOrderId) return;
    let cancelled = false;
    (async () => {
      setLoadingExisting(true);
      setScreenError(null);
      try {
        const row = await fetchPurchaseOrder(purchaseOrderId);
        if (!cancelled) reset(purchaseOrderToFormDefaults(row));
      } catch {
        if (!cancelled) setScreenError(t("detailLoadError"));
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [purchaseOrderId, isEdit, reset, t]);

  async function submit(values: PurchaseOrderFormValues) {
    const payload = mapPurchaseOrderFormToPayload(values);
    setSaving(true);
    try {
      const saved =
        isEdit && purchaseOrderId ? await updatePurchaseOrder(purchaseOrderId, payload) : await createPurchaseOrder(payload);
      toastSuccess(isEdit ? t("updatedToast") : t("createdToast"));
      router.replace(buildEntityDetailHrefAfterSave(routes.dashboard.purchaseOrders, saved.id, listBack));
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
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AppButton type="button" variant="secondary" size="sm" disabled={saving} onClick={() => router.push(listBack)}>
              {t("modal.cancel")}
            </AppButton>
            <AppButton type="submit" form="po-upsert-form" variant="primary" size="sm" loading={saving}>
              {t("modal.save")}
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
          <form id="po-upsert-form" className="space-y-10 p-4 sm:p-6" noValidate onSubmit={handleSubmit(submit)}>
            <section className="space-y-4 pb-1">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sections.basic")}
              </h2>
              <FormFieldRow cols="2">
                <Controller
                  control={control}
                  name="project"
                  render={({ field }) => (
                    <CheckmarkSelect
                      id="po-project"
                      label={t("fields.projectName")}
                      options={projectOptions}
                      value={field.value}
                      onChange={field.onChange}
                      emptyLabel={t("placeholders.project")}
                      disabled={saving}
                      listLabel={t("fields.projectName")}
                      portaled
                      searchable
                      clearable
                      onAdd={projectQuickCreate.onAdd}
                      addAriaLabel={projectQuickCreate.addAriaLabel}
                      addLabel={projectQuickCreate.addLabel}
                    />
                  )}
                />
                <Controller
                  control={control}
                  name="vendor"
                  render={({ field }) => (
                    <FieldGroup label={t("fields.vendorName")} htmlFor="po-vendor" required>
                      <CheckmarkSelect
                        id="po-vendor"
                        options={vendorOptions}
                        value={field.value}
                        onChange={(v) => {
                          field.onChange(v);
                          setValue("contact", "");
                        }}
                        emptyLabel={t("placeholders.vendor")}
                        disabled={saving}
                        invalid={!!errors.vendor}
                        listLabel={t("fields.vendorName")}
                        portaled
                        searchable
                        onAdd={projectId ? undefined : vendorQuickCreate.onAdd}
                        addAriaLabel={projectId ? undefined : vendorQuickCreate.addAriaLabel}
                        addLabel={projectId ? undefined : vendorQuickCreate.addLabel}
                      />
                      <FieldErrorText>{errors.vendor?.message}</FieldErrorText>
                    </FieldGroup>
                  )}
                />
              </FormFieldRow>
              <FormFieldRow cols="2">
                <Controller
                  control={control}
                  name="contact"
                  render={({ field }) => (
                    <CheckmarkSelect
                      id="po-contact"
                      label={t("fields.contactPerson")}
                      options={contactOptions}
                      value={field.value}
                      onChange={field.onChange}
                      emptyLabel={t("placeholders.contact")}
                      disabled={saving || !vendorId}
                      listLabel={t("fields.contactPerson")}
                      portaled
                      searchable
                      clearable
                      onAdd={contactQuickCreate.onAdd}
                      addAriaLabel={contactQuickCreate.addAriaLabel}
                      addLabel={contactQuickCreate.addLabel}
                    />
                  )}
                />
              </FormFieldRow>
            </section>

            <section className="space-y-6 pt-1">
              <EntityAddressesFields
                control={control}
                register={register}
                setValue={setValue}
                clearErrors={clearErrors}
                errors={errors}
                disabled={saving}
                idPrefix="po-address"
                includeGeo={false}
                labels={{
                  sectionTitle: t("fields.addresses"),
                  add: t("addresses.add"),
                  remove: t("addresses.remove"),
                  rowLabel: (index) => t("addresses.rowLabel", { number: index  }),
                  addressType: t("fields.addressType"),
                  addressLine1: t("fields.addressLine1"),
                  addressLine2: t("fields.addressLine2"),
                  country: t("fields.country"),
                  state: t("fields.state"),
                  city: t("fields.city"),
                  pincode: t("fields.zipCode"),
                  countryPlaceholder: t("placeholders.country"),
                  statePlaceholder: t("placeholders.state"),
                  cityPlaceholder: t("placeholders.city"),
                  addressTypeBilling: t("addressType.billing"),
                  addressTypeShipping: t("addressType.shipping"),
                  addressTypeOther: t("addressType.other"),
                }}
              />
            </section>

            <section className="space-y-6">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sections.metadata")}
              </h2>
              <FormFieldRow cols="2">
                <FieldGroup label={t("fields.dueDate")} htmlFor="po-due">
                  <SurfaceDateInput id="po-due" type="date" disabled={saving} {...register("due_date")} />
                </FieldGroup>
                <Controller
                  control={control}
                  name="payment_terms"
                  render={({ field }) => (
                    <CheckmarkSelect
                      id="po-payment-terms"
                      label={t("fields.paymentTerms")}
                      options={paymentTermOptions}
                      value={field.value}
                      onChange={field.onChange}
                      emptyLabel={t("placeholders.paymentTerms")}
                      disabled={saving}
                      listLabel={t("fields.paymentTerms")}
                      portaled
                    />
                  )}
                />
              </FormFieldRow>
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {t("sections.lineItems")}
                </h2>
                <AppButton
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={saving || !vendorId}
                  onClick={() => append(emptyPurchaseOrderLineItem())}
                >
                  {t("lineItems.addItem")}
                </AppButton>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full min-w-[820px] text-left text-sm">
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
                      const row = lineItems[index];
                      const filteredItems = itemOptionsForGroup(row?.group ?? "");
                      const lineAmount = computeLineAmount(
                        parseMoneyValue(row?.quantity),
                        parseMoneyValue(row?.rate),
                      );
                      return (
                        <tr key={field.id} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-3 py-2 align-top">
                            <Controller
                              control={control}
                              name={`line_items.${index}.group`}
                              render={({ field: groupField }) => (
                                <CheckmarkSelect
                                  options={groupOptions}
                                  value={groupField.value}
                                  onChange={(v) => {
                                    groupField.onChange(v);
                                    setValue(`line_items.${index}.group_name`, v ? (groupLabelById.get(v) ?? "") : "", {
                                      shouldDirty: true,
                                    });
                                    setValue(`line_items.${index}.item`, "", { shouldDirty: true });
                                    setValue(`line_items.${index}.item_name`, "", { shouldDirty: true });
                                    setValue(`line_items.${index}.rate`, "", { shouldDirty: true });
                                  }}
                                  emptyLabel={t("placeholders.group")}
                                  disabled={saving || !vendorId}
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
                                name={`line_items.${index}.item`}
                                render={({ field: itemField }) => (
                                  <CheckmarkSelect
                                    options={filteredItems}
                                    value={itemField.value}
                                    invalid={!!errors.line_items?.[index]?.item}
                                    onChange={(v) => {
                                      itemField.onChange(v);
                                      setValue(
                                        `line_items.${index}.item_name`,
                                        v ? (itemLabelById.get(v) ?? "") : "",
                                        { shouldDirty: true },
                                      );
                                      if (v && /^\d+$/.test(v)) {
                                        const itemId = Number.parseInt(v, 10);
                                        const price = itemPriceById.get(itemId);
                                        const linkedGroupId = itemGroupById.get(itemId);
                                        if (linkedGroupId != null && linkedGroupId > 0) {
                                          const groupKey = String(linkedGroupId);
                                          setValue(`line_items.${index}.group`, groupKey, {
                                            shouldDirty: true,
                                          });
                                          setValue(
                                            `line_items.${index}.group_name`,
                                            groupLabelById.get(groupKey) ?? "",
                                            { shouldDirty: true },
                                          );
                                        }
                                        const currentQty = parseMoneyValue(lineItems[index]?.quantity);
                                        if (!Number.isFinite(currentQty) || currentQty <= 0) {
                                          setValue(`line_items.${index}.quantity`, "1", {
                                            shouldDirty: true,
                                          });
                                        }
                                        if (price != null && Number.isFinite(price)) {
                                          setValue(`line_items.${index}.rate`, String(price), {
                                            shouldDirty: true,
                                          });
                                        }
                                      }
                                    }}
                                    emptyLabel={
                                      vendorId
                                        ? t("lineItems.selectProduct")
                                        : t("placeholders.vendor")
                                    }
                                    disabled={saving || !vendorId}
                                    portaled
                                    searchable
                                    size="sm"
                                    className="h-8"
                                  />
                                )}
                              />
                              <FieldErrorText>{errors.line_items?.[index]?.item?.message}</FieldErrorText>
                            </div>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <NumericInput
                              size="sm"
                              integer
                              value={row?.quantity ?? ""}
                              invalid={Boolean(errors.line_items?.[index]?.quantity)}
                              disabled={saving}
                              onChange={(next) =>
                                setValue(`line_items.${index}.quantity`, next, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                })
                              }
                            />
                            <FieldErrorText>{errors.line_items?.[index]?.quantity?.message}</FieldErrorText>
                          </td>
                          <td className="px-3 py-2 align-top">
                            <input type="hidden" {...register(`line_items.${index}.rate`)} />
                            <MoneyInput
                              size="sm"
                              readOnly
                              tabIndex={-1}
                              aria-readonly
                              aria-label={t("lineItems.rate")}
                              value={row?.rate ?? ""}
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <div
                              className={cn(
                                surfaceInputClassName,
                                "flex h-8 w-32 items-center px-2.5 text-sm tabular-nums text-slate-900 dark:text-slate-100",
                              )}
                              aria-label={t("lineItems.amount")}
                            >
                              {formatMoneyDisplay(lineAmount, locale)}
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
              <div className="ml-auto max-w-sm rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t("totals.totalAmount")}
                  </span>
                  <span className="text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatMoneyDisplay(totalBalance, locale)}
                  </span>
                </div>
              </div>
            </section>

            <section className="space-y-6">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sections.notes")}
              </h2>
              <FormFieldRow cols="2">
                <FieldGroup label={t("fields.vendorNotes")} htmlFor="po-vendor-notes">
                  <textarea
                    id="po-vendor-notes"
                    rows={3}
                    className={cn(surfaceTextareaClassName, "min-h-[80px]")}
                    disabled={saving}
                    maxLength={FIELD_MAX_LENGTH.DESCRIPTION}
                    {...register("vendor_notes", rhfRegisterOptions("description"))}
                  />
                </FieldGroup>
                <FieldGroup label={t("fields.internalNotes")} htmlFor="po-internal-notes">
                  <textarea
                    id="po-internal-notes"
                    rows={3}
                    className={cn(surfaceTextareaClassName, "min-h-[80px]")}
                    disabled={saving}
                    maxLength={FIELD_MAX_LENGTH.DESCRIPTION}
                    {...register("internal_notes", rhfRegisterOptions("description"))}
                  />
                </FieldGroup>
              </FormFieldRow>
            </section>
          </form>
        )}
      </SurfaceShell>
    </div>
  );
}
