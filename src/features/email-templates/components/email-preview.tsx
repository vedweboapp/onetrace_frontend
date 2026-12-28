"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Monitor, Paperclip, Smartphone, X } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import { AppModal } from "@/shared/ui";
import type { EmailTemplateAttachment } from "@/features/email-templates/types/email-template.types";
import { emailContentCss, formatFileSize, sanitizeEmailHtml } from "@/features/email-templates/utils/email-html.util";

type Device = "desktop" | "mobile";

type PreviewProps = {
  subject: string;
  body: string;
  attachments?: EmailTemplateAttachment[];
};

function DeviceToggle({ value, onChange }: { value: Device; onChange: (d: Device) => void }) {
  const t = useTranslations("Dashboard.emailTemplates");
  return (
    <div role="group" aria-label={t("preview")} className="inline-flex shrink-0 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
      {([["desktop", Monitor], ["mobile", Smartphone]] as const).map(([d, Icon]) => (
        <button
          key={d}
          type="button"
          title={t(d)}
          aria-label={t(d)}
          aria-pressed={value === d}
          onClick={() => onChange(d)}
          className={cn(
            "inline-flex size-8 items-center justify-center rounded-md transition",
            value === d
              ? "bg-white text-[color:var(--dash-accent)] shadow-sm dark:bg-slate-950"
              : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200",
          )}
        >
          <Icon className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}

function PreviewFrame({ subject, body, attachments = [], device, wide }: PreviewProps & { device: Device; wide?: boolean }) {
  const t = useTranslations("Dashboard.emailTemplates");
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = React.useState(120);

  const doc = React.useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base target="_blank"><style>html,body{margin:0;background:#fff}body{padding:20px 24px}${emailContentCss("body")}</style></head><body>${sanitizeEmailHtml(body)}</body></html>`,
    [body],
  );

  const measure = React.useCallback(() => {
    const d = frameRef.current?.contentDocument;
    if (d?.body) setHeight(Math.max(80, Math.ceil(d.body.getBoundingClientRect().height)));
  }, []);

  React.useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const ro = new ResizeObserver(measure);
    ro.observe(frame);
    return () => ro.disconnect();
  }, [measure]);

  const onLoad = () => {
    measure();
    frameRef.current?.contentDocument?.querySelectorAll("img").forEach((img) => img.addEventListener("load", measure));
  };

  return (
    <div className="flex justify-center bg-slate-100 p-4 sm:p-6 dark:bg-slate-900">
      <div
        data-device={device}
        className={cn(
          "w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition-[max-width] duration-200",
          device === "mobile" ? "max-w-[375px]" : wide ? "max-w-full" : "max-w-[640px]",
        )}
      >
        <div className="border-b border-slate-100 bg-slate-50 px-6 py-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{t("subject")}</p>
          <p className="mt-1 break-words text-sm font-medium text-slate-900">{subject.trim() || t("noSubject")}</p>
        </div>
        <iframe
          ref={frameRef}
          title={t("previewTitle")}
          sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          srcDoc={doc}
          onLoad={onLoad}
          className="block w-full border-0"
          style={{ height }}
        />
        {attachments.length > 0 ? (
          <ul className="flex flex-wrap gap-2 border-t border-slate-100 px-6 py-3">
            {attachments.map((a) => (
              <li key={a.id} className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 px-2 py-1 text-xs text-slate-600">
                <Paperclip className="size-3 shrink-0" aria-hidden />
                <span className="truncate">{a.name}</span>
                <span className="shrink-0 text-slate-400">{formatFileSize(a.size)}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function PreviewHeader({ device, onDevice, onClose }: { device: Device; onDevice: (d: Device) => void; onClose?: () => void }) {
  const t = useTranslations("Dashboard.emailTemplates");
  return (
    <div className="flex items-start justify-between gap-4 px-5 py-4">
      <div className="min-w-0">
        <h2 id={onClose ? "email-preview-title" : undefined} className="text-base font-semibold text-slate-900 dark:text-slate-100">{t("previewTitle")}</h2>
        <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{t("previewSubtitle")}</p>
      </div>
      <div className="flex items-center gap-2">
        <DeviceToggle value={device} onChange={onDevice} />
        {onClose ? (
          <button type="button" aria-label="Close" onClick={onClose} className="inline-flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="size-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function EmailPreviewPanel(props: PreviewProps) {
  const [device, setDevice] = React.useState<Device>("desktop");
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <PreviewHeader device={device} onDevice={setDevice} />
      <PreviewFrame {...props} device={device} wide />
    </section>
  );
}

export function EmailPreviewModal({ open, onClose, ...props }: PreviewProps & { open: boolean; onClose: () => void }) {
  const [device, setDevice] = React.useState<Device>("desktop");
  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="5xl"
      showCloseButton={false}
      titleId="email-preview-title"
      className="[&>div:first-child]:hidden [&>div:last-child]:!p-0"
    >
      <PreviewHeader device={device} onDevice={setDevice} onClose={onClose} />
      <PreviewFrame {...props} device={device} />
    </AppModal>
  );
}
