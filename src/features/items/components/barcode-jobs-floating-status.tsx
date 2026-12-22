"use client";

import { Loader2, Printer, ScanBarcode, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useBarcodeJobsStore } from "../store/barcode-jobs.store";

/**
 * Floating progress indicator for background barcode PDF generation.
 * Mounted in the dashboard shell so users can switch tabs while polling runs.
 */
export function BarcodeJobsFloatingStatus() {
  const t = useTranslations("Dashboard.items.barcode");
  const jobs = useBarcodeJobsStore((s) => s.jobs);
  const dismissJob = useBarcodeJobsStore((s) => s.dismissJob);
  const openCompletedSheet = useBarcodeJobsStore((s) => s.openCompletedSheet);

  const visible = jobs.filter((j) => !j.dismissed);
  if (visible.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-50 flex w-72 flex-col gap-2"
      role="status"
      aria-live="polite"
    >
      {visible.map((job) => {
        const pct =
          job.percent != null
            ? Math.max(0, Math.min(100, Math.round(job.percent)))
            : job.total > 0 && job.processed > 0
              ? Math.max(0, Math.min(100, Math.round((job.processed / job.total) * 100)))
              : null;

        return (
          <div
            key={job.taskId}
            className="rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <ScanBarcode className="size-4 shrink-0 text-[color:var(--dash-accent,#0284c7)]" aria-hidden />
                <span>{t("generatingTitle")}</span>
              </div>
              <button
                type="button"
                onClick={() => dismissJob(job.taskId)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label={t("dismiss")}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
            {job.completed && job.barcodes?.length ? (
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  {t("readyToast")}
                </span>
                <button
                  type="button"
                  onClick={() => openCompletedSheet(job.taskId)}
                  className="inline-flex items-center gap-1 rounded-md bg-[color:var(--dash-accent,#0284c7)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
                >
                  <Printer className="size-3" aria-hidden />
                  Print
                </button>
              </div>
            ) : (
              <>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5 capitalize">
                    <Loader2 className="size-3 animate-spin" aria-hidden />
                    {job.status}
                  </span>
                  <span className="tabular-nums">
                    {job.total > 0 && job.processed > 0
                      ? t("progressCount", { processed: job.processed, total: job.total })
                      : pct != null
                        ? `${pct}%`
                        : job.total > 0
                          ? t("progressCount", { processed: 0, total: job.total })
                          : ""}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={
                      pct != null
                        ? "h-full rounded-full bg-[color:var(--dash-accent,#0284c7)] transition-all duration-300"
                        : "h-full w-1/3 animate-pulse rounded-full bg-[color:var(--dash-accent,#0284c7)]"
                    }
                    style={pct != null ? { width: `${Math.max(6, pct)}%` } : undefined}
                  />
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
