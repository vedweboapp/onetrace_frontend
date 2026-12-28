"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ArrowLeft, Eye, FileText, Paperclip, X } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/core/utils/http.util";
import { routes } from "@/shared/config/routes";
import { getRawApiErrors } from "@/core/errors/api-field-errors.util";
import { toastApiError, toastError, toastSuccess } from "@/shared/feedback/app-toast";
import {
  AppButton, CheckmarkSelect, ConfirmDialog, DashboardLoadErrorState, FieldErrorText, FieldLabel, surfaceInputClassName,
} from "@/shared/ui";
import { createEmailTemplate, updateEmailTemplate } from "@/features/email-templates/api/email-template.api";
import { extractEmailVariables } from "@/features/email-templates/api/email-variables.api";
import { useEmailTemplate } from "@/features/email-templates/hooks/use-email-template";
import { EmailBodyEditor, type EmailBodyEditorHandle } from "@/features/email-templates/components/email-body-editor";
import { EmailPreviewModal } from "@/features/email-templates/components/email-preview";
import { EmailVariablePicker } from "@/features/email-templates/components/email-variable-picker";
import { useEmailModules, useEmailVariables } from "@/features/email-templates/hooks/use-email-modules";
import type { EmailTemplate, EmailTemplatePayload } from "@/features/email-templates/types/email-template.types";
import {
  emailAttachmentView, formatFileSize, isEmailBodyEmpty, sanitizeEmailHtml, type EmailAttachmentView,
} from "@/features/email-templates/utils/email-html.util";

const MAX_FILE_MB = 10;

type FormAttachment = EmailAttachmentView & { savedId?: number; file?: File };

export function EmailTemplateFormScreen({ templateId }: { templateId?: string }) {
  const t = useTranslations("Dashboard.emailTemplates");
  const { template, loading, error, retry } = useEmailTemplate(templateId);

  if (loading) return <div className="my-6 h-64 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />;
  if (error) return <DashboardLoadErrorState title={t("loadError")} message={error} onRetry={retry} />;
  if (templateId && !template) return <DashboardLoadErrorState title={t("notFound")} />;
  return <EmailTemplateForm key={template?.id ?? "new"} template={template} />;
}

type Errors = Partial<Record<"name" | "module" | "subject" | "body" | "attachments", string>>;

const API_FIELD_MAP: Record<string, keyof Errors> = {
  template_name: "name",
  module_name: "module",
  subject: "subject",
  body: "body",
  attachments: "attachments",
};

function mapApiFieldErrors(error: unknown): Errors {
  const raw = getRawApiErrors(error);
  const out: Errors = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [apiKey, field] of Object.entries(API_FIELD_MAP)) {
    const value = (raw as Record<string, unknown>)[apiKey];
    const message = Array.isArray(value) ? value.find((v) => typeof v === "string") : value;
    if (typeof message === "string" && message.trim()) out[field] = message;
  }
  return out;
}

function EmailTemplateForm({ template }: { template: EmailTemplate | null }) {
  const t = useTranslations("Dashboard.emailTemplates");
  const router = useRouter();
  const modules = useEmailModules();
  const [name, setName] = React.useState(template?.template_name ?? "");
  const [moduleName, setModuleName] = React.useState(template?.module_name ?? "");
  const [subject, setSubject] = React.useState(template?.subject ?? "");
  const [body, setBody] = React.useState(template?.body ?? "");
  const [attachments, setAttachments] = React.useState<FormAttachment[]>(() =>
    (template?.attachments ?? []).map((a) => ({ ...emailAttachmentView(a), savedId: a.id })),
  );
  const [removedIds, setRemovedIds] = React.useState<number[]>([]);
  const [errors, setErrors] = React.useState<Errors>({});
  const [saving, setSaving] = React.useState(false);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [discardOpen, setDiscardOpen] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const subjectRef = React.useRef<HTMLInputElement>(null);
  const subjectCaret = React.useRef<{ start: number; end: number } | null>(null);
  const editorRef = React.useRef<EmailBodyEditorHandle>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  const moduleLabel =
    modules.modules.find((m) => m.value === moduleName)?.label ??
    (template?.module_name === moduleName ? template.module_label || moduleName : moduleName);
  const variables = useEmailVariables(moduleName, moduleLabel);

  const backHref = template ? routes.dashboard.settingsEmailTemplateDetail(template.id) : routes.dashboard.settingsEmailTemplates;

  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const touch = (field?: keyof Errors) => {
    setDirty(true);
    if (field) setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const rememberCaret = () => {
    const el = subjectRef.current;
    if (el) subjectCaret.current = { start: el.selectionStart ?? el.value.length, end: el.selectionEnd ?? el.value.length };
  };

  const insertIntoSubject = (token: string) => {
    const { start, end } = subjectCaret.current ?? { start: subject.length, end: subject.length };
    const next = subject.slice(0, start) + token + subject.slice(end);
    const pos = start + token.length;
    setSubject(next);
    touch("subject");
    subjectCaret.current = { start: pos, end: pos };
    requestAnimationFrame(() => {
      subjectRef.current?.focus();
      subjectRef.current?.setSelectionRange(pos, pos);
    });
  };

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const added: FormAttachment[] = [];
    for (const file of Array.from(files)) {
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        toastError(t("fileTooLarge", { name: file.name, limit: MAX_FILE_MB }));
        continue;
      }
      added.push({ key: `new-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: file.name, size: file.size, file });
    }
    if (added.length) {
      setAttachments((prev) => [...prev, ...added]);
      touch("attachments");
    }
  };

  const removeFile = (a: FormAttachment) => {
    setAttachments((prev) => prev.filter((x) => x.key !== a.key));
    if (a.savedId != null) {
      const id = a.savedId;
      setRemovedIds((prev) => [...prev, id]);
    }
    touch("attachments");
  };

  const leave = () => (dirty ? setDiscardOpen(true) : router.push(backHref));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: Errors = {};
    if (!name.trim()) next.name = t("nameRequired");
    if (!moduleName) next.module = t("moduleRequired");
    if (!subject.trim()) next.subject = t("subjectRequired");
    if (isEmailBodyEmpty(body)) next.body = t("bodyRequired");
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const cleanSubject = subject.trim();
      const cleanBody = sanitizeEmailHtml(body);
      const payload: EmailTemplatePayload = {
        template_name: name.trim(),
        module_name: moduleName,
        folder: template?.module_name === moduleName && template.folder ? template.folder : moduleLabel,
        subject: cleanSubject,
        body: cleanBody,
        variables: extractEmailVariables(cleanSubject, cleanBody),
        is_active: template?.is_active ?? true,
      };
      const files = {
        attachments: attachments.flatMap((a) => (a.file ? [a.file] : [])),
        deleted_attachment_ids: removedIds,
      };
      const saved = template
        ? await updateEmailTemplate(template.id, payload, files)
        : await createEmailTemplate(payload, files);
      setDirty(false);
      toastSuccess(template ? t("updated") : t("created"));
      router.push(routes.dashboard.settingsEmailTemplateDetail(saved.id));
    } catch (error) {
      const fieldErrors = mapApiFieldErrors(error);
      if (Object.keys(fieldErrors).length > 0) setErrors(fieldErrors);
      else toastApiError(error, t("saveError"));
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="flex w-full shrink-0 flex-col pb-10">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 py-5 dark:border-slate-800">
        <div className="min-w-0">
          <button type="button" onClick={leave} className="mb-2 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100">
            <ArrowLeft className="size-3.5" aria-hidden />
            {t("back")}
          </button>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">{template ? t("editTitle") : t("createTitle")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("formSubtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <AppButton variant="secondary" onClick={() => setPreviewOpen(true)}>
            <Eye className="size-3.5" aria-hidden />
            {t("preview")}
          </AppButton>
          <span className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[color:var(--dash-accent)]/10 px-3 text-xs font-medium text-[color:var(--dash-accent)]">
            <FileText className="size-3.5" aria-hidden />
            {template ? t("badgeEdit") : t("badgeNew")}
          </span>
        </div>
      </header>

      <div className="space-y-5 py-5">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="email-template-name" required>{t("templateName")}</FieldLabel>
            <input
              id="email-template-name"
              value={name}
              maxLength={150}
              onChange={(e) => { setName(e.target.value); touch("name"); }}
              placeholder={t("templateNamePlaceholder")}
              aria-invalid={Boolean(errors.name)}
              className={cn(surfaceInputClassName, errors.name && "border-red-500")}
            />
            <FieldErrorText>{errors.name}</FieldErrorText>
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="email-template-module" required>{t("module")}</FieldLabel>
            <CheckmarkSelect
              id="email-template-module"
              listLabel={t("module")}
              buttonAriaLabel={t("module")}
              options={modules.modules.map((m) => ({ value: m.value, label: m.label }))}
              value={moduleName}
              fallbackLabel={moduleLabel || undefined}
              onChange={(v) => { setModuleName(v); touch("module"); }}
              emptyLabel={t("modulePlaceholder")}
              invalid={Boolean(errors.module)}
              disabled={modules.loading}
              searchable
              portaled
              className="w-full"
            />
            <FieldErrorText>{errors.module}</FieldErrorText>
            {modules.error ? (
              <p className="text-xs text-red-600">
                {t("modulesError")}{" "}
                <button type="button" onClick={modules.retry} className="font-semibold underline">{t("retry")}</button>
              </p>
            ) : null}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-end justify-between gap-3">
            <FieldLabel htmlFor="email-template-subject" required>{t("subject")}</FieldLabel>
            <EmailVariablePicker moduleName={moduleName} variables={variables} onInsert={insertIntoSubject} />
          </div>
          <input
            id="email-template-subject"
            ref={subjectRef}
            value={subject}
            onChange={(e) => { setSubject(e.target.value); touch("subject"); rememberCaret(); }}
            onSelect={rememberCaret}
            onBlur={rememberCaret}
            placeholder={t("subjectPlaceholder")}
            aria-invalid={Boolean(errors.subject)}
            className={cn(surfaceInputClassName, errors.subject && "border-red-500")}
          />
          <FieldErrorText>{errors.subject}</FieldErrorText>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-end justify-between gap-3">
            <FieldLabel required>{t("emailBody")}</FieldLabel>
            <EmailVariablePicker moduleName={moduleName} variables={variables} onInsert={(token) => editorRef.current?.insertText(token)} />
          </div>
          <EmailBodyEditor
            ref={editorRef}
            initialValue={template?.body ?? ""}
            onChange={(html) => { setBody(html); touch("body"); }}
            onAttach={() => fileRef.current?.click()}
            invalid={Boolean(errors.body)}
          />
          <FieldErrorText>{errors.body}</FieldErrorText>
          <p className="text-xs text-slate-400">{t("editorHint")}</p>
        </div>

        <div className="space-y-1.5">
          <FieldLabel>{t("attachments")}</FieldLabel>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
            className="rounded-lg border border-dashed border-slate-300 p-3 dark:border-slate-700"
          >
            {attachments.length === 0 ? (
              <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-1 py-3 text-sm text-slate-500 hover:text-slate-800 dark:hover:text-slate-200">
                <Paperclip className="size-4" aria-hidden />
                {t("noFiles")}
              </button>
            ) : (
              <ul className="space-y-1.5">
                {attachments.map((a) => (
                  <li key={a.key} className="flex items-center gap-2 rounded-md bg-slate-50 px-3 py-2 text-sm dark:bg-slate-900">
                    <Paperclip className="size-3.5 shrink-0 text-slate-400" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">{a.name}</span>
                    {a.size > 0 ? <span className="shrink-0 text-xs text-slate-400">{formatFileSize(a.size)}</span> : null}
                    <button type="button" aria-label={t("removeFile", { name: a.name })} onClick={() => removeFile(a)} className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700">
                      <X className="size-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" onClick={() => fileRef.current?.click()} className="px-1 pt-1 text-xs font-medium text-[color:var(--dash-accent)] hover:underline">
                    + {t("attachFiles")}
                  </button>
                </li>
              </ul>
            )}
          </div>
          <FieldErrorText>{errors.attachments}</FieldErrorText>
          <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <AppButton variant="secondary" size="md" disabled={saving} onClick={leave}>{t("cancel")}</AppButton>
          <AppButton type="submit" size="md" loading={saving}>{template ? t("saveButton") : t("createButton")}</AppButton>
        </div>
      </div>

      <EmailPreviewModal open={previewOpen} onClose={() => setPreviewOpen(false)} subject={subject} body={body} attachments={attachments} />
      <ConfirmDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={() => { setDirty(false); router.push(backHref); }}
        title={t("discardTitle")}
        body={t("discardBody")}
        confirmLabel={t("discard")}
        cancelLabel={t("cancel")}
      />
    </form>
  );
}
