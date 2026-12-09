"use client";

import * as React from "react";
import { Copy, RotateCcw, Trash2 } from "lucide-react";
import type { Css } from "@/engine/schema/types";
import { findNode } from "@/engine/tree/path";
import { useEditorStore } from "../store/editor-store";

export function PropertyPanel() {
  const page = useEditorStore((s) => s.page);
  const selectedId = useEditorStore((s) => s.selectedId);
  const activeBreakpoint = useEditorStore((s) => s.activeBreakpoint);
  const updateBlockProps = useEditorStore((s) => s.updateBlockProps);
  const updateBlockStyle = useEditorStore((s) => s.updateBlockStyle);
  const resetBreakpointStyle = useEditorStore((s) => s.resetBreakpointStyle);
  const removeBlock = useEditorStore((s) => s.removeBlock);
  const duplicateBlock = useEditorStore((s) => s.duplicateBlock);

  const selectedNode = React.useMemo(
    () => (selectedId ? findNode(page.root, selectedId) : null),
    [page.root, selectedId],
  );

  if (!selectedNode) {
    return (
      <aside className="flex w-72 shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
          Properties ({activeBreakpoint})
        </div>
        <div className="p-4 text-xs text-slate-400">
          Select an element on the canvas to inspect.
        </div>
      </aside>
    );
  }

  const bpStyles = selectedNode.styles[activeBreakpoint] ?? {};
  const isOverride = (key: keyof Css) =>
    activeBreakpoint !== "desktop" && bpStyles[key] !== undefined;

  const getStyleVal = (key: keyof Css) =>
    String(bpStyles[key] ?? selectedNode.styles.desktop[key] ?? "");

  const renderStyleInput = (label: string, key: keyof Css, placeholder = "") => (
    <div key={String(key)}>
      <div className="mb-1 flex items-center justify-between">
        <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {label}
          {isOverride(key) ? (
            <span className="ml-1 inline-block size-1.5 rounded-full bg-blue-500" title="Overridden on this breakpoint" />
          ) : null}
        </label>
        {isOverride(key) && activeBreakpoint !== "desktop" ? (
          <button
            type="button"
            onClick={() => resetBreakpointStyle(selectedNode.id, activeBreakpoint, key)}
            title="Reset override"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <RotateCcw className="size-3" />
          </button>
        ) : null}
      </div>
      <input
        type="text"
        value={getStyleVal(key)}
        placeholder={placeholder}
        onChange={(e) =>
          updateBlockStyle(selectedNode.id, activeBreakpoint, { [key]: e.target.value })
        }
        className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      />
    </div>
  );

  return (
    <aside className="flex w-72 shrink-0 flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {selectedNode.type} ({activeBreakpoint})
        </span>
        {selectedNode.id !== page.root.id ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => duplicateBlock(selectedNode.id)}
              title="Duplicate (Ctrl+D)"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <Copy className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => removeBlock(selectedNode.id)}
              title="Delete (Del)"
              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ) : null}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        {selectedNode.type === "image" ? (
          <div className="space-y-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Image</div>
            <input
              type="text"
              value={selectedNode.props.src}
              onChange={(e) => updateBlockProps(selectedNode.id, { src: e.target.value })}
              placeholder="Image URL"
              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="text"
              value={selectedNode.props.alt}
              onChange={(e) => updateBlockProps(selectedNode.id, { alt: e.target.value })}
              placeholder="Alt text"
              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <label className="block cursor-pointer rounded border border-dashed border-slate-300 px-2 py-1.5 text-center text-[11px] text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
              Upload Image
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === "string") {
                      updateBlockProps(selectedNode.id, {
                        src: reader.result,
                        alt: selectedNode.props.alt || file.name,
                      });
                    }
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </div>
        ) : null}

        {selectedNode.type === "button" ? (
          <div className="space-y-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Button</div>
            <input
              type="text"
              value={selectedNode.props.label}
              onChange={(e) => updateBlockProps(selectedNode.id, { label: e.target.value })}
              placeholder="Label"
              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
            <input
              type="text"
              value={selectedNode.props.href}
              onChange={(e) => updateBlockProps(selectedNode.id, { href: e.target.value })}
              placeholder="Link URL"
              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        ) : null}

        {selectedNode.type === "html" ? (
          <div className="space-y-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Custom HTML</div>
            <textarea
              rows={4}
              value={selectedNode.props.html}
              onChange={(e) => updateBlockProps(selectedNode.id, { html: e.target.value })}
              className="w-full rounded border border-slate-200 bg-white p-2 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        ) : null}

        {selectedNode.type === "spacer" ? (
          <div className="space-y-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div className="font-semibold text-slate-700 dark:text-slate-200">Spacer Size</div>
            <input
              type="text"
              value={String(selectedNode.props.size ?? "")}
              onChange={(e) =>
                updateBlockProps(selectedNode.id, { size: e.target.value })
              }
              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        ) : null}

        <div className="space-y-2.5">
          <div className="font-semibold text-slate-700 dark:text-slate-200">Styles</div>
          {renderStyleInput("Width", "width", "e.g. 100%, 320px")}
          {renderStyleInput("Padding", "padding", "e.g. 16px")}
          {renderStyleInput("Margin", "margin", "e.g. 0 auto")}
          {renderStyleInput("Background", "backgroundColor", "e.g. #ffffff")}
          {renderStyleInput("Text Color", "color", "e.g. #0f172a")}
          {renderStyleInput("Font Size", "fontSize", "e.g. 16px")}
          {renderStyleInput("Text Align", "textAlign", "left | center | right")}
        </div>
      </div>
    </aside>
  );
}
