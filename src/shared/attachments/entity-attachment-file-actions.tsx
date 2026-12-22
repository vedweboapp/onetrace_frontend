"use client";

import * as React from "react";
import { Copy, Download, FolderInput, Loader2, MoreVertical, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";

type Props = {
  deleting?: boolean;
  downloading?: boolean;
  onDownload?: () => void;
  onMove?: () => void;
  onCopy?: () => void;
  onDelete?: () => void;
  className?: string;
};

const iconBtn =
  "inline-flex size-7 items-center justify-center rounded-md transition disabled:opacity-50";

export function EntityAttachmentFileActions({
  deleting = false,
  downloading = false,
  onDownload,
  onMove,
  onCopy,
  onDelete,
  className,
}: Props) {
  const t = useTranslations("Dashboard.common.attachmentLibrary");
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!menuOpen) return;
    function onDoc(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen]);

  const desktopIcons = (
    <div className="hidden items-center gap-0.5 transition-opacity focus-within:opacity-100 group-hover:opacity-100 sm:flex [@media(hover:hover)]:opacity-0">
      {onDownload ? (
        <button
          type="button"
          disabled={downloading}
          onClick={onDownload}
          title={t("download")}
          className={cn(iconBtn, "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100")}
        >
          {downloading ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
        </button>
      ) : null}
      {onMove ? (
        <button
          type="button"
          onClick={onMove}
          title={t("moveTo")}
          className={cn(iconBtn, "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100")}
        >
          <FolderInput className="size-3.5" />
        </button>
      ) : null}
      {onCopy ? (
        <button
          type="button"
          onClick={onCopy}
          title={t("copyTo")}
          className={cn(iconBtn, "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100")}
        >
          <Copy className="size-3.5" />
        </button>
      ) : null}
      {onDelete ? (
        <button
          type="button"
          disabled={deleting}
          onClick={onDelete}
          title={t("delete")}
          className={cn(iconBtn, "text-rose-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40")}
        >
          <Trash2 className="size-3.5" />
        </button>
      ) : null}
    </div>
  );

  const mobileMenu = (
    <div ref={menuRef} className="relative sm:hidden">
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        title={t("moreActions")}
        className={cn(iconBtn, "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800")}
      >
        <MoreVertical className="size-3.5" />
      </button>
      {menuOpen ? (
        <div className="absolute right-0 top-8 z-20 min-w-[9.5rem] rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {onDownload ? (
            <button
              type="button"
              disabled={downloading}
              onClick={() => {
                setMenuOpen(false);
                onDownload();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {downloading ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
              {t("download")}
            </button>
          ) : null}
          {onMove ? (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onMove();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FolderInput className="size-3.5" />
              {t("moveTo")}
            </button>
          ) : null}
          {onCopy ? (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onCopy();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Copy className="size-3.5" />
              {t("copyTo")}
            </button>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setMenuOpen(false);
                onDelete();
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="size-3.5" />
              {t("delete")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  return (
    <div className={cn("flex items-center justify-end gap-0.5", className)}>
      {desktopIcons}
      {mobileMenu}
    </div>
  );
}
