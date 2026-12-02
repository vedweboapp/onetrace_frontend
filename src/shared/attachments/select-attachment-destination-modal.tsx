"use client";

import * as React from "react";
import { Folder, FolderOpen, Home, Loader2, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { AppButton, AppModal, surfaceInputClassName } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

export type AttachmentDestinationFolder = {
  id: number;
  name: string;
};

type Props = {
  open: boolean;
  mode: "move" | "copy";
  folders: AttachmentDestinationFolder[];
  /** Folder the file is already in (highlighted as current). */
  sourceFolderId?: number | null;
  fileName?: string | null;
  busy?: boolean;
  onClose: () => void;
  onSelect: (folderId: number | null) => void | Promise<void>;
};

export function SelectAttachmentDestinationModal({
  open,
  mode,
  folders,
  sourceFolderId = null,
  fileName,
  busy = false,
  onClose,
  onSelect,
}: Props) {
  const t = useTranslations("Dashboard.common.attachmentDestination");
  const [query, setQuery] = React.useState("");
  const [selectedId, setSelectedId] = React.useState<number | null | undefined>(undefined);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedId(undefined);
    setSubmitting(false);
  }, [open, mode, fileName]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...folders].sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return sorted;
    return sorted.filter((f) => f.name.toLowerCase().includes(q));
  }, [folders, query]);

  const canConfirm = selectedId !== undefined && !busy && !submitting;

  async function handleConfirm() {
    if (selectedId === undefined || submitting || busy) return;
    setSubmitting(true);
    try {
      await onSelect(selectedId);
    } finally {
      setSubmitting(false);
    }
  }

  const title = mode === "move" ? t("moveTitle") : t("copyTitle");
  const confirmLabel = mode === "move" ? t("moveHere") : t("copyHere");
  const isBusy = busy || submitting;

  return (
    <AppModal
      open={open}
      onClose={() => {
        if (!isBusy) onClose();
      }}
      title={title}
      titleId="attachment-destination-title"
      size="2xl"
      isBusy={isBusy}
      closeOnBackdrop={!isBusy}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <AppButton type="button" variant="secondary" size="sm" disabled={isBusy} onClick={onClose}>
            {t("cancel")}
          </AppButton>
          <AppButton
            type="button"
            variant="primary"
            size="sm"
            disabled={!canConfirm}
            loading={isBusy}
            onClick={() => void handleConfirm()}
          >
            {confirmLabel}
          </AppButton>
        </div>
      }
    >
      <div className="space-y-4">
        {fileName?.trim() ? (
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-600 dark:text-slate-300">{t("movingFile")}: </span>
            {fileName.trim()}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-200">{t("attachmentsRoot")}</span>
          {selectedId != null ? (
            <>
              <span aria-hidden>/</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {folders.find((f) => f.id === selectedId)?.name ?? t("folder")}
              </span>
            </>
          ) : selectedId === null ? (
            <>
              <span aria-hidden>/</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{t("rootFiles")}</span>
            </>
          ) : null}
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            aria-hidden
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            disabled={isBusy}
            className={cn(surfaceInputClassName, "w-full pl-9")}
            aria-label={t("searchPlaceholder")}
          />
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/50">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {t("chooseLocation")}
            </p>
            <p className="text-[11px] text-slate-400">{t("folderCount", { count: filtered.length })}</p>
          </div>

          <ul className="max-h-[min(22rem,50vh)] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {!query.trim() ? (
              <li>
                <DestinationRow
                  selected={selectedId === null}
                  current={sourceFolderId == null}
                  disabled={isBusy}
                  icon={<Home className="size-4" aria-hidden />}
                  label={t("rootFiles")}
                  hint={t("rootHint")}
                  onSelect={() => setSelectedId(null)}
                />
              </li>
            ) : null}

            {filtered.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t("noFolders")}
              </li>
            ) : (
              filtered.map((folder) => {
                const selected = selectedId === folder.id;
                const current = sourceFolderId === folder.id;
                return (
                  <li key={folder.id}>
                    <DestinationRow
                      selected={selected}
                      current={current}
                      disabled={isBusy}
                      icon={
                        selected ? (
                          <FolderOpen className="size-4 text-[color:var(--dash-accent,#0284c7)]" aria-hidden />
                        ) : (
                          <Folder className="size-4" aria-hidden />
                        )
                      }
                      label={folder.name}
                      onSelect={() => setSelectedId(folder.id)}
                    />
                  </li>
                );
              })
            )}
          </ul>
        </div>

        {isBusy ? (
          <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            {t("working")}
          </p>
        ) : null}
      </div>
    </AppModal>
  );
}

function DestinationRow({
  selected,
  current,
  disabled,
  icon,
  label,
  hint,
  onSelect,
}: {
  selected: boolean;
  current?: boolean;
  disabled?: boolean;
  icon: React.ReactNode;
  label: string;
  hint?: string;
  onSelect: () => void;
}) {
  const t = useTranslations("Dashboard.common.attachmentDestination");
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      onDoubleClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 px-3 py-2.5 text-left transition",
        selected
          ? "bg-[color:color-mix(in_srgb,var(--dash-accent,#0284c7)_12%,white)] dark:bg-[color:color-mix(in_srgb,var(--dash-accent,#0284c7)_22%,#0f172a)]"
          : "hover:bg-slate-50 dark:hover:bg-slate-900/50",
        disabled && "opacity-60",
      )}
    >
      <span
        className={cn(
          "inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
          selected
            ? "bg-white text-[color:var(--dash-accent,#0284c7)] shadow-sm dark:bg-slate-950"
            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{label}</span>
          {current ? (
            <span className="shrink-0 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-700 dark:text-slate-200">
              {t("current")}
            </span>
          ) : null}
        </span>
        {hint ? <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{hint}</span> : null}
      </span>
      <span
        className={cn(
          "size-4 shrink-0 rounded-full border-2",
          selected
            ? "border-[color:var(--dash-accent,#0284c7)] bg-[color:var(--dash-accent,#0284c7)]"
            : "border-slate-300 dark:border-slate-600",
        )}
        aria-hidden
      />
    </button>
  );
}
