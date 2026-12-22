"use client";

import * as React from "react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { surfaceInputClassName } from "./field-primitives";

type Props = {
  value: string;
  onCommit: (next: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputId?: string;
  debounceMs?: number;
  /** Compact toolbar control (Zoho/WMS list toolbars). */
  density?: "default" | "compact";
};

export function ListPageSearchField({
  value,
  onCommit,
  placeholder,
  ariaLabel,
  className,
  inputId,
  debounceMs = 400,
  density = "default",
}: Props) {
  const tList = useTranslations("Dashboard.list");
  const resolvedPlaceholder = placeholder ?? tList("searchPlaceholder");
  const resolvedAriaLabel = ariaLabel ?? tList("searchAria");
  const [local, setLocal] = React.useState(value ?? "");

  React.useEffect(() => {
    setLocal(value ?? "");
  }, [value]);

  const onCommitRef = React.useRef(onCommit);
  React.useEffect(() => {
    onCommitRef.current = onCommit;
  }, [onCommit]);

  React.useEffect(() => {
    const t = window.setTimeout(() => {
      const trimmed = local.trim();
      const urlTrimmed = (value ?? "").trim();
      if (trimmed !== urlTrimmed) {
        onCommitRef.current(local);
      }
    }, debounceMs);
    return () => window.clearTimeout(t);
  }, [debounceMs, local, value]);

  const compact = density === "compact";

  return (
    <div className={cn("relative min-w-0 flex-1 sm:max-w-sm", className)}>
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500",
          compact ? "left-2.5 size-3.5" : "left-3.5 size-4",
        )}
        strokeWidth={2}
        aria-hidden
      />
      <input
        id={inputId}
        type="search"
        value={local ?? ""}
        onChange={(e) => setLocal(e.target.value)}
        placeholder={resolvedPlaceholder}
        aria-label={resolvedAriaLabel}
        autoComplete="off"
        className={cn(
          surfaceInputClassName,
          compact
            ? "h-9 min-h-9 rounded-md border-slate-200/90 px-3 pl-8 text-[13px] shadow-none"
            : "pl-10",
        )}
      />
    </div>
  );
}
