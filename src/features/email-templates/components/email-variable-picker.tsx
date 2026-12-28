"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Plus, Search } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import type { EmailVariablesState } from "@/features/email-templates/hooks/use-email-modules";

type Props = {
  moduleName: string;
  variables: EmailVariablesState;
  onInsert: (token: string) => void;
  disabled?: boolean;
};

export function EmailVariablePicker({ moduleName, variables, onInsert, disabled }: Props) {
  const t = useTranslations("Dashboard.emailTemplates");
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const groups = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return variables.groups;
    return variables.groups
      .map((g) => ({
        ...g,
        variables: g.variables.filter(
          (v) => v.label.toLowerCase().includes(q) || v.key.toLowerCase().includes(q) || g.label.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.variables.length > 0);
  }, [variables.groups, query]);

  const message = (text: string, action?: React.ReactNode) => (
    <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
      <p>{text}</p>
      {action}
    </div>
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setQuery("");
          setOpen((v) => !v);
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <Plus className="size-3.5" aria-hidden />
        {t("insertVariable")}
        <ChevronDown className={cn("size-3 text-slate-400 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {!moduleName ? (
            message(t("selectModuleFirst"))
          ) : variables.loading ? (
            message(t("variablesLoading"))
          ) : variables.error ? (
            message(
              t("variablesError"),
              <button type="button" onClick={variables.retry} className="mt-2 text-xs font-semibold text-[color:var(--dash-accent)] hover:underline">
                {t("retry")}
              </button>,
            )
          ) : (
            <>
              <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                <Search className="size-3.5 shrink-0 text-slate-400" aria-hidden />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const first = groups[0]?.variables[0];
                      if (first) {
                        setOpen(false);
                        onInsert(first.token);
                      }
                    }
                  }}
                  placeholder={t("searchVariables")}
                  aria-label={t("searchVariables")}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
                />
              </div>
              <div role="listbox" aria-label={t("insertVariable")} className="max-h-72 overflow-y-auto py-1">
                {groups.length === 0
                  ? message(t("noVariables"))
                  : groups.map((g) => (
                      <div key={g.key} role="group" aria-label={g.label}>
                        <p className="sticky top-0 bg-slate-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {g.label}
                        </p>
                        {g.variables.map((v) => (
                          <button
                            key={v.token}
                            type="button"
                            role="option"
                            aria-selected={false}
                            onClick={() => {
                              setOpen(false);
                              onInsert(v.token);
                            }}
                            className="flex w-full flex-col px-3 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <span className="text-sm text-slate-800 dark:text-slate-100">{v.label}</span>
                            <span className="font-mono text-xs text-slate-400">{v.token}</span>
                          </button>
                        ))}
                      </div>
                    ))}
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
