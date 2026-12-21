"use client";

import { cn } from "@/core/utils/http.util";

type Props = {
  status: string | null | undefined;
  label: string;
  className?: string;
};

const TONES: Record<string, { pill: string; dot: string }> = {
  draft: {
    pill: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    dot: "bg-slate-400",
  },
  sent: {
    pill: "bg-sky-50 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300",
    dot: "bg-sky-500",
  },
  approved: {
    pill: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
    dot: "bg-emerald-500",
  },
  rejected: {
    pill: "bg-rose-50 text-rose-800 dark:bg-rose-950/45 dark:text-rose-200",
    dot: "bg-rose-500",
  },
};

export function QuotationStatusBadge({ status, label, className }: Props) {
  const norm = String(status ?? "").trim().toLowerCase();
  const tone = TONES[norm === "accepted" ? "approved" : norm] ?? TONES.draft;

  if (!label || label === "—") return <span className="text-slate-400">—</span>;

  return (
    <span
      className={cn(
        "inline-flex w-fit max-w-full shrink-0 self-start items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tone.pill,
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", tone.dot)} aria-hidden />
      {label}
    </span>
  );
}
