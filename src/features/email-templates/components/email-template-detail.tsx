"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Download, Paperclip } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/core/utils/http.util";
import { routes } from "@/shared/config/routes";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { downloadEntityAttachment, getEntityAttachmentUrl } from "@/shared/attachments/download-entity-attachment.util";
import {
  DetailSystemMetadataSection, EntityDetailErrorState, EntityDetailLoadingSkeleton, EntityDetailNotFoundState,
} from "@/shared/components/entity";
import { DetailBusinessCard } from "@/shared/components/layout/detail-business-card";
import { DetailEditableField } from "@/shared/components/layout/detail-editable-field";
import {
  DetailActiveStatusField, DetailMetricCard, DetailPagePadding, DetailPanelCard, activeStatusSelectOptions,
  detailPageBodyPaddingClassName, detailPageStackClassName, detailRecordInnerClassName, detailRecordSurfaceShellClassName,
} from "@/shared/components/layout/detail-metric-card";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import {
  entityDetailPageClassName, entityDetailSurfaceClassName, entityDetailSurfaceInnerClassName,
} from "@/shared/components/layout/detail-tab-layout";
import { EntityPathBreadcrumb } from "@/shared/components/layout/entity-path-breadcrumb";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useDetailPatch } from "@/shared/hooks/use-entity-detail-screen";
import { ConfirmDialog, DeleteButton, EditButton, SurfaceShell } from "@/shared/ui";
import { deleteEmailTemplate, updateEmailTemplate } from "@/features/email-templates/api/email-template.api";
import { EmailPreviewPanel } from "@/features/email-templates/components/email-preview";
import { EmailTemplateDefaultBadge } from "@/features/email-templates/components/email-template-default-badge";
import { useEmailModules } from "@/features/email-templates/hooks/use-email-modules";
import { useEmailTemplate } from "@/features/email-templates/hooks/use-email-template";
import type {
  EmailTemplate, EmailTemplateAttachment, EmailTemplateUpdatePayload,
} from "@/features/email-templates/types/email-template.types";
import {
  emailAttachmentView, emailModuleLabel, formatFileSize, resolveEmailMediaUrl,
} from "@/features/email-templates/utils/email-html.util";

function download(a: EmailTemplateAttachment) {
  void downloadEntityAttachment({ ...a, file: resolveEmailMediaUrl(getEntityAttachmentUrl(a)) });
}

function EmailTemplateDetailBody({
  detail,
  onSaved,
}: {
  detail: EmailTemplate;
  onSaved: (next: EmailTemplate) => void;
}) {
  const t = useTranslations("Dashboard.emailTemplates");
  const tMeta = useTranslations("Dashboard.common.detail");
  const tActions = useTranslations("Dashboard.common.actions");
  const dateFmt = useDashboardDateFormat();
  const { modules } = useEmailModules();
  const attachments = detail.attachments ?? [];

  const patchField = useDetailPatch(
    async (body: EmailTemplateUpdatePayload) => {
      const saved = await updateEmailTemplate(detail.id, body);
      onSaved({
        ...detail,
        ...saved,
        body: saved.body || detail.body,
        attachments: saved.attachments?.length ? saved.attachments : detail.attachments,
      });
    },
    { success: t("updated"), error: t("toggleActiveError") },
  );

  return (
    <DetailPagePadding className={detailPageBodyPaddingClassName}>
      <div className={detailPageStackClassName}>
        <DetailBusinessCard
          sectionTitle={t("details")}
          fields={[
            {
              key: "template_name",
              node: (
                <DetailEditableField
                  label={t("colName")}
                  value={detail.template_name}
                  kind="text"
                  required
                  requiredMessage={t("nameRequired")}
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField({ template_name: next })}
                >
                  {detail.template_name}
                </DetailEditableField>
              ),
            },
            {
              key: "module_name",
              node: <DetailMetricCard label={t("colModule")}>{emailModuleLabel(detail, modules) || "—"}</DetailMetricCard>,
            },
            {
              key: "status",
              node: (
                <DetailActiveStatusField
                  label={t("status")}
                  isActive={detail.is_active}
                  activeLabel={t("active")}
                  inactiveLabel={t("inactive")}
                  editAriaLabel={tActions("edit")}
                  onSave={(next) => patchField(next ? { is_active: true } : { is_active: false, is_default: false })}
                />
              ),
            },
            {
              key: "is_default",
              node: (
                <DetailEditableField
                  label={t("default")}
                  value={detail.is_default ? "true" : "false"}
                  kind="select"
                  options={activeStatusSelectOptions(t("yes"), t("no"))}
                  editAriaLabel={tActions("edit")}
                  locked={!detail.is_active}
                  lockedHint={t("defaultInactiveHint")}
                  onSave={(next) => patchField({ is_default: next === "true" })}
                >
                  {detail.is_default ? <EmailTemplateDefaultBadge /> : t("no")}
                </DetailEditableField>
              ),
            },
            {
              key: "id",
              node: <DetailMetricCard label="ID">#{detail.id}</DetailMetricCard>,
            },
          ]}
        />

        <DetailPanelCard title={t("attachments")} variant="flat">
          {attachments.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t("noAttachments")}</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {attachments.map((a) => {
                const view = emailAttachmentView(a);
                return (
                  <li key={a.id}>
                    <button type="button" onClick={() => download(a)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900">
                      <Paperclip className="size-3.5 text-slate-400" aria-hidden />
                      {view.name}
                      {view.size > 0 ? <span className="text-slate-400">{formatFileSize(view.size)}</span> : null}
                      <Download className="size-3.5 text-slate-400" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DetailPanelCard>

        <div className="px-4 py-4 sm:px-5">
          <EmailPreviewPanel subject={detail.subject} body={detail.body ?? ""} attachments={attachments.map(emailAttachmentView)} />
        </div>

        <DetailSystemMetadataSection
          createdAt={detail.created_at}
          modifiedAt={detail.modified_at}
          dateFmt={dateFmt}
          createdBy={detail.created_by}
          modifiedBy={detail.modified_by}
          defaultOpen
          labels={{
            sectionTitle: tMeta("systemMetadata"),
            createdAt: t("createdOn"),
            updatedAt: t("colLastModified"),
            createdBy: t("createdBy"),
            modifiedBy: t("colModifiedBy"),
            notModifiedYet: tMeta("notModifiedYet"),
          }}
        />
      </div>
    </DetailPagePadding>
  );
}

export function EmailTemplateDetail({ templateId }: { templateId: string }) {
  const t = useTranslations("Dashboard.emailTemplates");
  const router = useRouter();
  const { template, loading, error, retry, replace } = useEmailTemplate(templateId);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const listHref = routes.dashboard.settingsEmailTemplates;

  const remove = async () => {
    if (!template) return;
    setDeleting(true);
    try {
      await deleteEmailTemplate(template.id);
      toastSuccess(t("deleted"));
      router.push(listHref);
    } catch (err) {
      toastApiError(err, t("deleteError"));
      setDeleting(false);
    }
  };

  return (
    <div className={cn(entityDetailPageClassName, "pb-4")}>
      <DetailPageHeader
        title={
          template ? (
            <EntityPathBreadcrumb
              segments={[
                { label: t("listTitle"), href: listHref },
                { label: template.template_name },
              ]}
            />
          ) : (
            t("details")
          )
        }
        titleLoading={loading}
        backHref={listHref}
        backAriaLabel={t("back")}
        actions={
          template ? (
            <div className="flex flex-wrap gap-2">
              <DeleteButton onClick={() => setConfirmOpen(true)} />
              <EditButton onClick={() => router.push(routes.dashboard.settingsEmailTemplateEdit(template.id))} />
            </div>
          ) : null
        }
      />

      <SurfaceShell className={cn(detailRecordSurfaceShellClassName, entityDetailSurfaceClassName)}>
        <div className={cn(detailRecordInnerClassName, entityDetailSurfaceInnerClassName)}>
          {loading ? (
            <EntityDetailLoadingSkeleton />
          ) : error ? (
            <EntityDetailErrorState message={error} retryLabel={t("retry")} onRetry={retry} />
          ) : template ? (
            <EmailTemplateDetailBody detail={template} onSaved={replace} />
          ) : (
            <EntityDetailNotFoundState backHref={listHref} fill />
          )}
        </div>
      </SurfaceShell>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={remove}
        isBusy={deleting}
        title={t("deleteTitle")}
        body={t("deleteBody")}
        highlight={template?.template_name}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
      />
    </div>
  );
}
