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
  DetailMetricCard, DetailPagePadding, DetailPanelCard, DetailStatusMetric,
  detailPageBodyPaddingClassName, detailPageStackClassName, detailRecordInnerClassName, detailRecordSurfaceShellClassName,
} from "@/shared/components/layout/detail-metric-card";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import {
  entityDetailPageClassName, entityDetailSurfaceClassName, entityDetailSurfaceInnerClassName,
} from "@/shared/components/layout/detail-tab-layout";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { useDetailPatch } from "@/shared/hooks/use-entity-detail-screen";
import { AppButton, ConfirmDialog, DeleteButton, EditButton, SurfaceShell } from "@/shared/ui";
import { SettingsSwitch } from "@/features/settings/inventory/components/inventory-settings-ui";
import { deleteEmailTemplate, updateEmailTemplate } from "@/features/email-templates/api/email-template.api";
import { EmailPreviewPanel } from "@/features/email-templates/components/email-preview";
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

async function patchEmailTemplate(detail: EmailTemplate, body: EmailTemplateUpdatePayload): Promise<EmailTemplate> {
  const saved = await updateEmailTemplate(detail.id, body);
  return {
    ...detail,
    ...saved,
    body: saved.body || detail.body,
    attachments: saved.attachments?.length ? saved.attachments : detail.attachments,
  };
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

  const [savingDefault, setSavingDefault] = React.useState(false);

  const patchField = useDetailPatch(
    async (body: EmailTemplateUpdatePayload) => onSaved(await patchEmailTemplate(detail, body)),
    { success: t("updated"), error: t("toggleActiveError") },
  );

  const toggleDefault = async (next: boolean) => {
    setSavingDefault(true);
    try {
      onSaved(await patchEmailTemplate(detail, { is_default: next }));
      toastSuccess(next ? t("defaultSetToast") : t("defaultRemovedToast"));
    } catch (err) {
      toastApiError(err, t("toggleActiveError"));
    } finally {
      setSavingDefault(false);
    }
  };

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
                <DetailStatusMetric
                  label={t("status")}
                  isActive={detail.is_active}
                  activeLabel={t("active")}
                  inactiveLabel={t("inactive")}
                />
              ),
            },
            {
              key: "is_default",
              node: (
                <DetailMetricCard label={t("defaultTemplate")}>
                  <span
                    className="inline-flex items-center gap-2"
                    title={detail.is_active ? undefined : t("defaultInactiveHint")}
                  >
                    <SettingsSwitch
                      checked={detail.is_default}
                      onChange={(next) => void toggleDefault(next)}
                      disabled={savingDefault || !detail.is_active}
                      ariaLabel={t("defaultTemplate")}
                    />
                  </span>
                </DetailMetricCard>
              ),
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
  const [togglingActive, setTogglingActive] = React.useState(false);
  const listHref = routes.dashboard.settingsEmailTemplates;

  const toggleActive = async () => {
    if (!template) return;
    const next = !template.is_active;
    setTogglingActive(true);
    try {
      replace(await patchEmailTemplate(template, next ? { is_active: true } : { is_active: false, is_default: false }));
      toastSuccess(next ? t("activatedToast") : t("deactivatedToast"));
    } catch (err) {
      toastApiError(err, t("toggleActiveError"));
    } finally {
      setTogglingActive(false);
    }
  };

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
        title={template ? template.template_name : t("details")}
        titleLoading={loading}
        backHref={listHref}
        backAriaLabel={t("back")}
        actions={
          template ? (
            <div className="flex flex-wrap items-center gap-2">
              <AppButton
                type="button"
                variant="secondary"
                size="sm"
                loading={togglingActive}
                disabled={togglingActive}
                onClick={() => void toggleActive()}
              >
                {template.is_active ? t("deactivate") : t("activate")}
              </AppButton>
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
