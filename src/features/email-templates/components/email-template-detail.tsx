"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, Download, Info, Paperclip } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { downloadEntityAttachment, getEntityAttachmentUrl } from "@/shared/attachments/download-entity-attachment.util";
import { useDashboardDateFormat } from "@/shared/hooks/use-dashboard-date-format";
import { formatFlexibleApiDate } from "@/shared/utils/api-date-parse.util";
import { AppButton, ConfirmDialog, DashboardLoadErrorState } from "@/shared/ui";
import { deleteEmailTemplate } from "@/features/email-templates/api/email-template.api";
import { EmailPreviewPanel } from "@/features/email-templates/components/email-preview";
import { useEmailModules } from "@/features/email-templates/hooks/use-email-modules";
import { useEmailTemplate } from "@/features/email-templates/hooks/use-email-template";
import type { EmailTemplateAttachment } from "@/features/email-templates/types/email-template.types";
import {
  emailAttachmentView, emailModuleLabel, emailUserName, formatFileSize, resolveEmailMediaUrl,
} from "@/features/email-templates/utils/email-html.util";

function download(a: EmailTemplateAttachment) {
  void downloadEntityAttachment({ ...a, file: resolveEmailMediaUrl(getEntityAttachmentUrl(a)) });
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm text-slate-900 dark:text-slate-100">{children}</dd>
    </div>
  );
}

export function EmailTemplateDetail({ templateId }: { templateId: string }) {
  const t = useTranslations("Dashboard.emailTemplates");
  const dateFmt = useDashboardDateFormat();
  const router = useRouter();
  const { modules } = useEmailModules();
  const { template, loading, error, retry } = useEmailTemplate(templateId);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  if (loading) return <div className="my-6 h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />;
  if (error) return <DashboardLoadErrorState title={t("loadError")} message={error} onRetry={retry} />;
  if (!template) return <DashboardLoadErrorState title={t("notFound")} />;

  const attachments = template.attachments ?? [];

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteEmailTemplate(template.id);
      toastSuccess(t("deleted"));
      router.push(routes.dashboard.settingsEmailTemplates);
    } catch (err) {
      toastApiError(err, t("deleteError"));
      setDeleting(false);
    }
  };

  return (
    <div className="w-full shrink-0 space-y-4 py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link href={routes.dashboard.settingsEmailTemplates} aria-label={t("back")} className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <ArrowLeft className="size-4" aria-hidden />
            </Link>
            <h1 className="truncate text-xl font-semibold text-slate-900 dark:text-slate-50">{template.template_name}</h1>
          </div>
          <p className="mt-0.5 pl-8 text-xs text-slate-500">{t("templateId", { id: template.id })}</p>
        </div>
        <div className="flex items-center gap-2">
          <AppButton variant="secondary" className="!border-red-100 !bg-red-50 !text-red-600 hover:!bg-red-100 dark:!border-red-900 dark:!bg-red-950/40 dark:!text-red-300" onClick={() => setConfirmOpen(true)}>
            {t("delete")}
          </AppButton>
          <AppButton onClick={() => router.push(routes.dashboard.settingsEmailTemplateEdit(template.id))}>{t("editTemplate")}</AppButton>
        </div>
      </header>

      <section className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("details")}</h2>
          <Info className="size-4 text-slate-300" aria-hidden />
        </div>
        <dl className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("colName")}>{template.template_name}</Field>
          <Field label={t("colModule")}>{emailModuleLabel(template, modules)}</Field>
          <Field label={t("colFolder")}>{template.folder || "—"}</Field>
          <Field label={t("createdBy")}>{emailUserName(template.created_by) || "—"}</Field>
          <div className="sm:col-span-2 lg:col-span-4">
            <Field label={t("attachments")}>
              {attachments.length === 0 ? (
                <span className="text-slate-400">{t("noAttachments")}</span>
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
            </Field>
          </div>
        </dl>
        <p className="border-t border-slate-100 bg-slate-50 px-5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          {t("createdAt", { date: formatFlexibleApiDate(template.created_at, dateFmt) })}
        </p>
      </section>

      <EmailPreviewPanel subject={template.subject} body={template.body ?? ""} attachments={attachments.map(emailAttachmentView)} />

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={remove}
        isBusy={deleting}
        title={t("deleteTitle")}
        body={t("deleteBody")}
        highlight={template.template_name}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
      />
    </div>
  );
}
