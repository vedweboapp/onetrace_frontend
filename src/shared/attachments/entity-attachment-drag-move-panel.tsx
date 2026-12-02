"use client";

import * as React from "react";
import { Folder, Inbox } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";

export type DragMoveFolder = {
  id: number;
  name: string;
};

type Props = {
  open: boolean;
  folders: DragMoveFolder[];
  /** Current folder — excluded from move targets. */
  sourceFolderId?: number | null;
  /** Highlighted drop target (`null` = unfiled). */
  dragOverTargetId?: number | null | undefined;
  includeUnfiled?: boolean;
  onTargetDragEnter?: (e: React.DragEvent, folderId: number | null) => void;
  onTargetDragOver?: (e: React.DragEvent, folderId: number | null) => void;
  onTargetDragLeave?: (e: React.DragEvent, folderId: number | null) => void;
  onTargetDrop?: (e: React.DragEvent, folderId: number | null) => void;
  className?: string;
};

export function EntityAttachmentDragMovePanel({
  open,
  folders,
  sourceFolderId = null,
  dragOverTargetId,
  includeUnfiled = true,
  onTargetDragEnter,
  onTargetDragOver,
  onTargetDragLeave,
  onTargetDrop,
  className,
}: Props) {
  const t = useTranslations("Dashboard.common.attachmentDestination");
  const tLib = useTranslations("Dashboard.common.attachmentLibrary");

  const targets = React.useMemo(
    () =>
      [...folders]
        .filter((f) => f.id !== sourceFolderId)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [folders, sourceFolderId],
  );

  if (!open) return null;

  const showUnfiled = includeUnfiled && sourceFolderId != null;
  const empty = !showUnfiled && targets.length === 0;

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-sky-200 bg-white shadow-sm dark:border-sky-900/60 dark:bg-slate-950",
        className,
      )}
    >
      <div className="border-b border-slate-100 bg-sky-50/80 px-3 py-2 dark:border-slate-800 dark:bg-sky-950/30">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
          {tLib("moveTo")}
        </h3>
      </div>

      {empty ? (
        <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {t("noOtherFolders")}
        </p>
      ) : (
        <ul className="max-h-56 overflow-y-auto overscroll-contain">
          {showUnfiled ? (
            <li>
              <DropTargetRow
                active={dragOverTargetId === null}
                icon={<Inbox className="size-4" aria-hidden />}
                label={t("unfiledHint")}
                onDragEnter={onTargetDragEnter ? (e) => onTargetDragEnter(e, null) : undefined}
                onDragOver={onTargetDragOver ? (e) => onTargetDragOver(e, null) : undefined}
                onDragLeave={onTargetDragLeave ? (e) => onTargetDragLeave(e, null) : undefined}
                onDrop={onTargetDrop ? (e) => onTargetDrop(e, null) : undefined}
              />
            </li>
          ) : null}
          {targets.map((folder) => (
            <li key={folder.id}>
              <DropTargetRow
                active={dragOverTargetId === folder.id}
                icon={<Folder className="size-4" aria-hidden />}
                label={folder.name}
                onDragEnter={onTargetDragEnter ? (e) => onTargetDragEnter(e, folder.id) : undefined}
                onDragOver={onTargetDragOver ? (e) => onTargetDragOver(e, folder.id) : undefined}
                onDragLeave={onTargetDragLeave ? (e) => onTargetDragLeave(e, folder.id) : undefined}
                onDrop={onTargetDrop ? (e) => onTargetDrop(e, folder.id) : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DropTargetRow({
  active,
  icon,
  label,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  active?: boolean;
  icon: React.ReactNode;
  label: string;
  onDragEnter?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}) {
  return (
    <div
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        "flex w-full items-center gap-2.5 border-b border-slate-100 px-3 py-2.5 last:border-b-0 dark:border-slate-800/80",
        active
          ? "bg-[color:color-mix(in_srgb,var(--dash-accent,#0284c7)_12%,white)] dark:bg-[color:color-mix(in_srgb,var(--dash-accent,#0284c7)_20%,#0f172a)]"
          : "bg-white dark:bg-slate-950",
      )}
    >
      <span
        className={cn(
          "inline-flex size-7 shrink-0 items-center justify-center rounded-md",
          active
            ? "bg-white text-[color:var(--dash-accent,#0284c7)] shadow-sm dark:bg-slate-950"
            : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300",
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-slate-100">
        {label}
      </span>
    </div>
  );
}
