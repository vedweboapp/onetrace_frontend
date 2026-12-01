"use client";

import * as React from "react";
import { Monitor, Tablet, Smartphone, Undo2, Redo2, Eye, Save, Code2 } from "lucide-react";
import type { Breakpoint } from "@/engine/schema/types";
import { useEditorStore } from "../store/editor-store";

export function TopBar({ onSave }: { onSave?: () => void }) {
  const activeBreakpoint = useEditorStore((s) => s.activeBreakpoint);
  const setBreakpoint = useEditorStore((s) => s.setBreakpoint);
  const zoom = useEditorStore((s) => s.zoom);
  const setZoom = useEditorStore((s) => s.setZoom);
  const dirty = useEditorStore((s) => s.dirty);
  const page = useEditorStore((s) => s.page);
  const pastCount = useEditorStore((s) => s.past.length);
  const futureCount = useEditorStore((s) => s.future.length);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const viewMode = useEditorStore((s) => s.viewMode);
  const setViewMode = useEditorStore((s) => s.setViewMode);

  const breakpoints: { id: Breakpoint; label: string; icon: React.ReactNode }[] = [
    { id: "desktop", label: "Desktop", icon: <Monitor className="size-3.5" /> },
    { id: "tablet", label: "Tablet", icon: <Tablet className="size-3.5" /> },
    { id: "mobile", label: "Mobile", icon: <Smartphone className="size-3.5" /> },
  ];

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={pastCount === 0}
          onClick={undo}
          title="Undo (Ctrl+Z)"
          className="inline-flex size-8 items-center justify-center rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Undo2 className="size-4" />
        </button>
        <button
          type="button"
          disabled={futureCount === 0}
          onClick={redo}
          title="Redo (Ctrl+Shift+Z)"
          className="inline-flex size-8 items-center justify-center rounded text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Redo2 className="size-4" />
        </button>
        <span className="ml-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          {page.meta.title}
          {dirty ? " •" : ""}
        </span>
      </div>

      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
        {breakpoints.map((bp) => (
          <button
            key={bp.id}
            type="button"
            onClick={() => setBreakpoint(bp.id)}
            title={bp.label}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              activeBreakpoint === bp.id
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
            }`}
          >
            {bp.icon}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setViewMode(viewMode === "render" ? "html" : "render")}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
            viewMode === "html"
              ? "border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
              : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
        >
          <Code2 className="size-3.5" />
          <span>{viewMode === "html" ? "Render" : "HTML"}</span>
        </button>

        <select
          aria-label="Zoom"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value={0.5}>50%</option>
          <option value={0.75}>75%</option>
          <option value={1}>100%</option>
          <option value={1.25}>125%</option>
        </select>

        <a
          href={`/en/preview/${page.id}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Eye className="size-3.5" />
          <span>Preview</span>
        </a>

        <button
          type="button"
          onClick={onSave}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
        >
          <Save className="size-3.5" />
          <span>Save</span>
        </button>
      </div>
    </header>
  );
}
