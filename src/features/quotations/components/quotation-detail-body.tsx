"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { formatContactName } from "@/features/contacts/utils/contact-name.util";
import { updateQuotation } from "@/features/quotations/api/quotation.api";
import {
  QUOTE_CATEGORY,
  resolveQuotationQuoteCategory,
} from "@/features/quotations/constants/quotation-category";
import type { QuotationDetail } from "@/features/quotations/types/quotation.types";
import type { ProjectContactPerson, ProjectContactPersonContactRef } from "@/features/projects/types/project.types";
import type { QuotationDraft } from "@/features/quotations/types/quotation-draft.types";
import { QuotationDraftComposer } from "@/features/quotations/components/quotation-draft-composer";
import RichTextEditor from "@/shared/form/components/rich-text-editor";
import {
  getQuotationAdditionalContactEntries,
  getQuotationCustomerId,
  getQuotationProjectId,
  getQuotationSiteIds,
  getQuotationTagIds,
  quotationCustomerLabel,
  quotationProjectLabel,
  quotationSiteListRows,
  quotationTagLabel,
} from "@/features/quotations/utils/quotation-nested-fields.util";
import {
  quotationSiteSnapshotToAddressMapPoint,
  siteToAddressMapPoint,
} from "@/features/quotations/utils/quotation-site-map.util";
import { seedDraftFromQuoteSections } from "@/features/quotations/utils/quotation-draft-seed.util";
import {
  QUOTATION_STATUS_OPTIONS,
  normalizeQuotationStatusValue,
  quotationStatusLabel,
} from "@/features/quotations/utils/quotation-status.util";
import type { Site } from "@/features/sites/types/site.types";
import { DetailEntityLink, DetailSystemMetadataSection } from "@/shared/components/entity";
import { DetailEditableField } from "@/shared/components/layout/detail-editable-field";
import { DetailMultiValue, DetailMultiValueItem } from "@/shared/components/layout/detail-multi-value";
import { DetailFormattedAddress, hasDetailAddress } from "@/shared/components/layout/detail-formatted-address";
import { What3WordsInline } from "@/shared/components/layout/what3words-inline";
import {
  DetailPageMapLayout,
  detailMapFillClassName,
  detailMapViewportClassName,
} from "@/shared/components/layout/detail-page-map-layout";
import { DetailRelatedSection, RelatedSummaryInline } from "@/shared/components/entity/related-list-slots";
import { Users } from "lucide-react";
import {
  DataTable,
  DataTableBody,
  DataTableHead,
  DataTableRow,
  DataTableScroll,
  DataTableTd,
  DataTableTh,
} from "@/shared/ui";
import {
  DetailMetricsGrid,
  DetailPagePadding,
  DetailPanelCard,
} from "@/shared/components/layout/detail-metric-card";
import { useDetailPatch } from "@/shared/hooks/use-entity-detail-screen";
import type { CheckmarkSelectOption } from "@/shared/ui/checkmark-select";
import { routes } from "@/shared/config/routes";
import {
  formatApiDateForHtmlDateInput,
  formatFlexibleApiDate,
} from "@/shared/utils/api-date-parse.util";
import { cn } from "@/core/utils/http.util";

function resolveContactRoleRows(
  contacts: ProjectContactPerson[] | null | undefined,
): { id?: number; titleName: string; name: string; email: string; phone: string }[] {
  if (!Array.isArray(contacts)) return [];
  return contacts.map((entry) => {
    const flatName = entry.contact_name ?? null;
    const flatEmail = entry.contact_email ?? null;
    const flatPhone = entry.contact_phone ?? null;
    const flatTitleName = entry.title_name ?? null;
    const ref =
      entry.contact && typeof entry.contact === "object"
        ? (entry.contact as ProjectContactPersonContactRef)
        : null;
    const name =
      flatName ||
      (ref ? `${ref.first_name ?? ""} ${ref.last_name ?? ""}`.trim() || ref.name?.trim() || "" : "");
    const email = flatEmail || ref?.email || "";
    const phone = flatPhone || ref?.phone || "";
    const titleName = flatTitleName || (typeof entry.title === "string" ? entry.title : "") || "";
    return { id: entry.id, titleName, name, email, phone };
  });
}

type PersonRow = { key: string; role: string; name: string; email: string; phone: string; href?: string };

function personFromRef(raw: unknown): { id?: number; name: string; email: string; phone: string } | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number") return { id: raw, name: `#${raw}`, email: "", phone: "" };
  if (typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const name =
    formatContactName(r as Parameters<typeof formatContactName>[0]) ||
    str(r.full_name) ||
    str(r.username) ||
    str(r.email);
  return {
    id: typeof r.id === "number" ? r.id : undefined,
    name,
    email: str(r.email),
    phone: str(r.phone) || str(r.phone_number),
  };
}

/** Salesperson, customer contacts and titled contact roles as one compact related-list table. */
function QuotationPeopleTable({
  rows,
  t,
}: {
  rows: PersonRow[];
  t: ReturnType<typeof useTranslations<"Dashboard.quotations">>;
}) {
  const title = t("detail.sectionPeople");
  const emptyLabel = t("detail.peopleEmpty");
  return (
    <DetailRelatedSection id="people" title={title} icon={Users} count={rows.length}>
      {rows.length === 0 ? (
        <p data-related-empty="" className="text-[13px] italic text-slate-400">
          {emptyLabel}
        </p>
      ) : (
        <div data-related-table="">
          <DataTableScroll data-related-scroll="">
            <DataTable className="min-w-full">
              <DataTableHead>
                <tr>
                  <DataTableTh>{t("detail.peopleColRole")}</DataTableTh>
                  <DataTableTh>{t("detail.peopleColName")}</DataTableTh>
                  <DataTableTh>{t("detail.peopleColEmail")}</DataTableTh>
                  <DataTableTh>{t("detail.peopleColPhone")}</DataTableTh>
                </tr>
              </DataTableHead>
              <DataTableBody>
                {rows.map((row) => (
                  <DataTableRow key={row.key}>
                    <DataTableTd>
                      <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {row.role}
                      </span>
                    </DataTableTd>
                    <DataTableTd className="font-medium text-slate-900 dark:text-slate-100">
                      {row.href ? (
                        <a href={row.href} className={detailEntityLinkClassName}>
                          {row.name || "—"}
                        </a>
                      ) : (
                        row.name || "—"
                      )}
                    </DataTableTd>
                    <DataTableTd>{row.email || "—"}</DataTableTd>
                    <DataTableTd className="tabular-nums">{row.phone || "—"}</DataTableTd>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </DataTableScroll>
        </div>
      )}
    </DetailRelatedSection>
  );
}

const AddressMultiMiniMap = dynamic(
  () => import("@/shared/components/maps/address-multi-mini-map").then((m) => m.AddressMultiMiniMap),
  {
    ssr: false,
    loading: () => (
      <div className={cn(detailMapViewportClassName, "w-full animate-pulse bg-slate-200/80 dark:bg-slate-800/80")} />
    ),
  },
);

const detailEntityLinkClassName =
  "font-medium text-blue-600 underline-offset-2 hover:underline";

type Props = {
  detail: QuotationDetail;
  /** Top-level quote tab content — no nested Details / Scope subtabs. */
  panel?: "details" | "pricing";
  /** When `customer` is a bare id, resolve the name from your clients cache. */
  customerName?: string;
  /** When `project` is a bare id, resolve the name from your projects cache. */
  projectName?: string;
  /** Resolve site labels when API returns bare ids. */
  siteNames?: Record<number, string>;
  /** When `tags` are bare ids, resolve display names from your tags cache. */
  tagLookup?: Record<number, string>;
  siteDetails: Site[];
  siteDetailsLoading: boolean;
  dateFmt: Intl.DateTimeFormat;
  dueFmt: Intl.DateTimeFormat;
  /** Refresh detail after a successful quick-edit PATCH. */
  onSaved?: () => void;
  clientOptions?: CheckmarkSelectOption[];
  projectOptions?: CheckmarkSelectOption[];
  siteOptions?: CheckmarkSelectOption[];
  tagOptions?: CheckmarkSelectOption[];
  contactOptions?: CheckmarkSelectOption[];
  salespersonOptions?: CheckmarkSelectOption[];
};

export function QuotationDetailBody({
  detail,
  panel = "details",
  customerName,
  projectName,
  siteNames,
  tagLookup,
  siteDetails,
  siteDetailsLoading,
  dateFmt,
  dueFmt,
  onSaved,
  clientOptions = [],
  projectOptions = [],
  siteOptions = [],
  tagOptions = [],
}: Props) {
  const t = useTranslations("Dashboard.quotations");
  const tMeta = useTranslations("Dashboard.common.detail");
  const tActions = useTranslations("Dashboard.common.actions");

  const statusOptions = React.useMemo(
    () =>
      QUOTATION_STATUS_OPTIONS.map((row) => ({
        value: row.value,
        label: t(row.labelKey),
      })),
    [t],
  );

  const patchField = useDetailPatch(
    (body: Parameters<typeof updateQuotation>[1]) => updateQuotation(detail.id, body),
    { success: t("updatedToast"), error: t("saveError") },
    onSaved,
  );

  const siteRows = React.useMemo(() => quotationSiteListRows(detail, siteNames), [detail, siteNames]);

  const siteMapPoints = React.useMemo(() => {
    if (siteDetails.length > 0) {
      return siteDetails.map((site) => siteToAddressMapPoint(site));
    }
    const snapshots = [
      ...(detail.site_snapshots ?? []),
      ...(detail.site_snapshot ? [detail.site_snapshot] : []),
    ];
    return snapshots.map((snap) => quotationSiteSnapshotToAddressMapPoint(snap));
  }, [detail.site_snapshot, detail.site_snapshots, siteDetails]);

  const quoteSectionsSorted = React.useMemo(() => {
    const rows = detail.quote_sections;
    if (!rows?.length) return [];
    return [...rows].sort((a, b) => a.section_order - b.section_order);
  }, [detail.quote_sections]);

  const quoteCategory = resolveQuotationQuoteCategory(detail);
  const isServiceQuotation = quoteCategory === QUOTE_CATEGORY.service;

  const quoteSectionsSeedKey = React.useMemo(
    () => `${detail.id}:${detail.modified_at ?? detail.created_at}:${quoteSectionsSorted.length}`,
    [detail.id, detail.modified_at, detail.created_at, quoteSectionsSorted.length],
  );

  const [scopeDraft, setScopeDraft] = React.useState<QuotationDraft | null>(null);

  React.useEffect(() => {
    if (quoteSectionsSorted.length > 0) {
      setScopeDraft(seedDraftFromQuoteSections(quoteSectionsSorted));
    } else if (isServiceQuotation) {
      setScopeDraft({ sections: [] });
    } else {
      setScopeDraft(null);
    }
  }, [quoteSectionsSeedKey, quoteSectionsSorted, isServiceQuotation]);

  const noopDraftChange = React.useCallback<React.Dispatch<React.SetStateAction<QuotationDraft | null>>>(
    () => undefined,
    [],
  );

  const additionalContactEntries = React.useMemo(
    () => getQuotationAdditionalContactEntries(detail.additional_customer_contact),
    [detail.additional_customer_contact],
  );
  const customerId = getQuotationCustomerId(detail.customer);
  const projectId = getQuotationProjectId(detail.project);

  const dueLabel = formatFlexibleApiDate(detail.due_date, dueFmt);
  const statusValue = normalizeQuotationStatusValue(detail.status);

  const desc = detail.description?.trim() ?? "";
  const modifiedAt = detail.modified_at ?? detail.created_at;

  const overviewCard = (
    <DetailPanelCard title={t("detail.sectionOverview")}>
      <DetailMetricsGrid>
        <DetailEditableField
          label={t("table.status")}
          value={statusValue}
          kind="select"
          options={statusOptions}
          editAriaLabel={tActions("edit")}
          onSave={(next) => patchField({ status: next })}
        >
          {quotationStatusLabel(detail.status, t)}
        </DetailEditableField>
        <DetailEditableField
          label={t("fields.quoteName")}
          value={detail.quote_name}
          kind="text"
          required
          requiredMessage={t("validation.quoteName")}
          editAriaLabel={tActions("edit")}
          onSave={(next) => patchField({ quote_name: next })}
        >
          {detail.quote_name}
        </DetailEditableField>
        <DetailEditableField
          label={t("fields.customer")}
          value={customerId != null ? String(customerId) : ""}
          kind="select"
          options={clientOptions}
          required
          requiredMessage={t("validation.customer")}
          editAriaLabel={tActions("edit")}
          onSave={(next) => patchField({ customer: Number(next) })}
        >
          {customerId != null ? (
            <DetailEntityLink href={`${routes.dashboard.clients}/${customerId}`} className={detailEntityLinkClassName}>
              {quotationCustomerLabel(detail.customer, customerName ?? null)}
            </DetailEntityLink>
          ) : (
            quotationCustomerLabel(detail.customer, customerName ?? null)
          )}
        </DetailEditableField>
        {(detail.quote_category === QUOTE_CATEGORY.project || projectId != null) ? (
          <DetailEditableField
            label={t("fields.project")}
            value={projectId != null ? String(projectId) : ""}
            kind="select"
            options={projectOptions}
            required
            requiredMessage={t("validation.project")}
            editAriaLabel={tActions("edit")}
            onSave={(next) => patchField({ project: Number(next) })}
          >
            {projectId != null ? (
              <DetailEntityLink href={`${routes.dashboard.projects}/${projectId}`} className={detailEntityLinkClassName}>
                {quotationProjectLabel(detail.project, projectName ?? null)}
              </DetailEntityLink>
            ) : (
              quotationProjectLabel(detail.project, projectName ?? null)
            )}
          </DetailEditableField>
        ) : null}

        <DetailEditableField
          label={t("fields.sites")}
          kind="multiselect"
          values={getQuotationSiteIds(detail).map(String)}
          options={siteOptions}
          required
          requiredMessage={t("validation.sites")}
          editAriaLabel={tActions("edit")}
          empty="—"
          onSaveValues={(next) =>
            patchField({ sites: next.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0) })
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

        <DetailEditableField
          label={t("fields.tags")}
          kind="multiselect"
          values={getQuotationTagIds(detail.tags).map(String)}
          options={tagOptions}
          editAriaLabel={tActions("edit")}
          empty="—"
          onSaveValues={(next) =>
            patchField({ tags: next.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0) })
          }
        >
          <DetailMultiValue>
            {(Array.isArray(detail.tags) ? detail.tags : []).map((tag, index) => {
              const id = typeof tag === "number" ? tag : tag && typeof tag === "object" && typeof tag.id === "number" ? tag.id : null;
              if (id == null || id <= 0) return null;
              const label = quotationTagLabel(tag, tagLookup?.[id] ?? null);
              if (!label || label === "—") return null;
              return (
                <DetailMultiValueItem key={`${id}-${index}`} title={label}>
                  {label}
                </DetailMultiValueItem>
              );
            })}
          </DetailMultiValue>
        </DetailEditableField>
        <DetailEditableField
          label={t("fields.orderNumber")}
          value={detail.order_number ?? ""}
          kind="text"
          editAriaLabel={tActions("edit")}
          empty="—"
          onSave={(next) => patchField({ order_number: next || null })}
        >
          {detail.order_number?.trim() ? detail.order_number : null}
        </DetailEditableField>
        <DetailEditableField
          label={t("fields.dueDate")}
          value={formatApiDateForHtmlDateInput(detail.due_date)}
          kind="date"
          editAriaLabel={tActions("edit")}
          empty="—"
          onSave={(next) => patchField({ due_date: next || null })}
        >
          {dueLabel !== "—" ? dueLabel : null}
        </DetailEditableField>
        <DetailEditableField
          label={t("fields.clientResponse")}
          empty="—"
        >
          {detail.comment?.trim() ? (
            <p className="min-w-0 whitespace-pre-wrap break-words text-sm font-bold leading-relaxed [overflow-wrap:anywhere] text-slate-700 dark:text-slate-300">
              {detail.comment}
            </p>
          ) : "-"}
        </DetailEditableField>
        <DetailEditableField
          span="full"
          label={t("fields.description")}
          value={desc}
          kind="text"
          multiline
          editAriaLabel={tActions("edit")}
          empty="—"
          onSave={(next) => patchField({ description: next || null })}
          renderEditor={({ draft, setDraft, saving }) => (
            <RichTextEditor
              value={draft}
              onChange={setDraft}
              readOnly={saving}
            />
          )}
        >
          {desc && desc !== "<p></p>" ? (
            <div
              className="prose prose-sm dark:prose-invert max-w-none w-full min-w-0 py-1 text-slate-700 dark:text-slate-300 [&_p]:my-1 [&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:my-1.5 [&_blockquote]:border-l-[3px] [&_blockquote]:border-[color:var(--dash-accent,#111111)] [&_blockquote]:pl-3 [&_a]:text-blue-500 [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: desc }}
            />
          ) : null}
        </DetailEditableField>
      </DetailMetricsGrid>
    </DetailPanelCard>
  );

  const siteLocationSplit = React.useMemo(() => {
    if (siteRows.length === 0 && siteMapPoints.length === 0 && !siteDetailsLoading) return null;

    const addressNodes =
      siteDetails.length > 0 ? (
        <ul className="space-y-4">
          {siteDetails.map((site) => (
            <li key={site.id} className="space-y-2 border-t border-slate-200/80 pt-4 first:border-t-0 first:pt-0 dark:border-slate-800">
              {hasDetailAddress({
                line1: site.address_line_1,
                line2: site.address_line_2,
                city: site.city,
                state: site.state,
                pincode: site.pincode,
                country: site.country,
              }) ? (
                <DetailFormattedAddress
                  line1={site.address_line_1}
                  line2={site.address_line_2}
                  city={site.city}
                  state={site.state}
                  pincode={site.pincode}
                  country={site.country}
                  emptyMessage={<p className="text-sm text-slate-500 dark:text-slate-400">—</p>}
                />
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t("mapNoStructuredAddress")}</p>
              )}
              <What3WordsInline value={site.what3words} label={t("fields.what3words")} />
            </li>
          ))}
        </ul>
      ) : siteDetailsLoading ? null : (
        <p className="text-sm text-slate-500 dark:text-slate-400">{t("mapNoStructuredAddress")}</p>
      );

    const mapNode =
      siteDetailsLoading && siteMapPoints.length === 0 ? (
        <div className="h-full w-full animate-pulse bg-slate-100 dark:bg-slate-800" />
      ) : (
        <AddressMultiMiniMap
          points={siteMapPoints}
          className={detailMapFillClassName}
          mapClassName="h-full min-h-0 flex-1"
        />
      );

    return { address: addressNodes, map: mapNode };
  }, [siteDetails, siteDetailsLoading, siteMapPoints, siteRows.length, t]);

  const showMapColumn = siteLocationSplit != null;

  const peopleRows: PersonRow[] = (() => {
    const rows: PersonRow[] = [];
    const contactHref = (id?: number) => (id != null ? `${routes.dashboard.contacts}/${id}` : undefined);
    const sales = personFromRef(detail.salesperson);
    if (sales) rows.push({ key: "sales", role: t("fields.salesperson"), ...sales });
    const primary = personFromRef(detail.primary_customer_contact);
    if (primary) {
      rows.push({ key: "primary", role: t("fields.primaryContact"), ...primary, href: contactHref(primary.id) });
    }
    additionalContactEntries.forEach((entry, index) => {
      const p = personFromRef(entry.kind === "id" ? entry.id : entry.contact);
      if (p) {
        rows.push({ key: `addl-${index}`, role: t("fields.additionalContacts"), ...p, href: contactHref(p.id) });
      }
    });
    resolveContactRoleRows(
      detail.contacts ??
        (detail as unknown as Record<string, ProjectContactPerson[] | undefined>).quotation_contact_persons ??
        (detail as unknown as Record<string, ProjectContactPerson[] | undefined>).contact_persons,
    ).forEach((r, index) => {
      rows.push({
        key: `title-${r.id ?? index}`,
        role: r.titleName || "—",
        name: r.name,
        email: r.email,
        phone: r.phone,
      });
    });
    return rows;
  })();

  if (panel === "pricing") {
    return (
      <DetailPagePadding>
        <DetailPanelCard>
          {scopeDraft ? (
            <QuotationDraftComposer
              draft={scopeDraft}
              onDraftChange={noopDraftChange}
              saving={false}
              canShow
              readOnly
              allowManualLines
              sectionKindTabs={isServiceQuotation}
            />
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("page.editQuoteScopeEmpty")}</p>
          )}
        </DetailPanelCard>
      </DetailPagePadding>
    );
  }

  return (
    <DetailPagePadding>
      <DetailPageMapLayout
        showMap={showMapColumn}
        mapFillHeight={showMapColumn}
        mapTitle={t("detail.sectionMap")}
        map={siteLocationSplit?.map ?? null}
      >
        <RelatedSummaryInline />
        {overviewCard}

        {showMapColumn ? (
          <DetailPanelCard title={t("detail.sectionSiteAddress")}>
            {siteLocationSplit?.address ?? (
              <p className="text-sm text-slate-500 dark:text-slate-400">{t("mapNoStructuredAddress")}</p>
            )}
          </DetailPanelCard>
        ) : null}

        <QuotationPeopleTable rows={peopleRows} t={t} />

        <DetailSystemMetadataSection
          createdAt={detail.created_at}
          modifiedAt={modifiedAt}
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
      </DetailPageMapLayout>
    </DetailPagePadding>
  );
}
