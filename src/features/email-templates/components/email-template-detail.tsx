"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Download, Info, Paperclip } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { toastError, toastSuccess } from "@/shared/feedback/app-toast";
import { AppButton, ConfirmDialog, DashboardLoadErrorState } from "@/shared/ui";
import { deleteEmailTemplates, fetchEmailTemplate } from "@/features/email-templates/api/email-template.api";
import { EmailPreviewPanel } from "@/features/email-templates/components/email-preview";
import type { EmailTemplate, EmailTemplateAttachment } from "@/features/email-templates/types/email-template.types";
import { formatEmailDate, formatFileSize } from "@/features/email-templates/utils/email-html.util";

function download(a: EmailTemplateAttachment) {
  const url = URL.createObjectURL(a.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = a.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  const locale = useLocale();
  const router = useRouter();
  const [template, setTemplate] = React.useState<EmailTemplate | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    fetchEmailTemplate(templateId)
      .then((row) => !cancelled && setTemplate(row))
      .catch(() => !cancelled && setTemplate(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [templateId]);

  if (loading) return <div className="my-6 h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />;
  if (!template) return <DashboardLoadErrorState title={t("notFound")} />;

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteEmailTemplates([template.id]);
      toastSuccess(t("deleted"));
      router.push(routes.dashboard.settingsEmailTemplates);
    } catch {
      toastError(t("saveError"));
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
            <h1 className="truncate text-xl font-semibold text-slate-900 dark:text-slate-50">{template.name}</h1>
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
          <Field label={t("colName")}>{template.name}</Field>
          <Field label={t("colModule")}>{template.moduleLabel || template.module}</Field>
          <Field label={t("colFolder")}>{template.folder || "—"}</Field>
          <Field label={t("createdBy")}>{template.createdBy || "—"}</Field>
          <div className="sm:col-span-2 lg:col-span-4">
            <Field label={t("attachments")}>
              {template.attachments.length === 0 ? (
                <span className="text-slate-400">{t("noAttachments")}</span>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {template.attachments.map((a) => (
                    <li key={a.id}>
                      <button type="button" onClick={() => download(a)} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900">
                        <Paperclip className="size-3.5 text-slate-400" aria-hidden />
                        {a.name}
                        <span className="text-slate-400">{formatFileSize(a.size)}</span>
                        <Download className="size-3.5 text-slate-400" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
          </div>
        </dl>
        <p className="border-t border-slate-100 bg-slate-50 px-5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          {t("createdAt", { date: formatEmailDate(template.createdAt, locale) })}
        </p>
      </section>

      <EmailPreviewPanel subject={template.subject} body={template.body} attachments={template.attachments} />

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={remove}
        isBusy={deleting}
        title={t("deleteTitle")}
        body={t("deleteBody")}
        highlight={template.name}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
      />
    </div>
  );
}
