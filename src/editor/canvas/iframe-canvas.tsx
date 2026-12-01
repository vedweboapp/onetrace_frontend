"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  Table,
  Underline,
  Undo2,
} from "lucide-react";
import { exportPage } from "@/engine/export/export-page";
import { PageRenderer } from "@/engine/registry/render-page";
import type { Breakpoint } from "@/engine/schema/types";
import { findNode } from "@/engine/tree/path";
import { createTiptapTextAdapter } from "@/engine/text/adapters/tiptap";
import type { TextEditorAdapter } from "@/engine/text/adapter";
import { useEditorStore } from "../store/editor-store";

const BREAKPOINT_WIDTHS: Record<Breakpoint, number> = {
  desktop: 1280,
  tablet: 768,
  mobile: 375,
};

type BoxRect = { left: number; top: number; width: number; height: number; label: string };

export function IframeCanvas() {
  const page = useEditorStore((s) => s.page);
  const activeBreakpoint = useEditorStore((s) => s.activeBreakpoint);
  const zoom = useEditorStore((s) => s.zoom);
  const selectedId = useEditorStore((s) => s.selectedId);
  const hoveredId = useEditorStore((s) => s.hoveredId);
  const editingTextId = useEditorStore((s) => s.editingTextId);
  const viewMode = useEditorStore((s) => s.viewMode);

  const selectNode = useEditorStore((s) => s.selectNode);
  const hoverNode = useEditorStore((s) => s.hoverNode);
  const setEditingTextId = useEditorStore((s) => s.setEditingTextId);
  const updateTextContent = useEditorStore((s) => s.updateTextContent);
  const updateBlockProps = useEditorStore((s) => s.updateBlockProps);
  const removeBlock = useEditorStore((s) => s.removeBlock);
  const duplicateBlock = useEditorStore((s) => s.duplicateBlock);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);

  const iframeRef = React.useRef<HTMLIFrameElement>(null);
  const [mountNode, setMountNode] = React.useState<HTMLElement | null>(null);
  const adapterRef = React.useRef<TextEditorAdapter | null>(null);

  const [selectedRect, setSelectedRect] = React.useState<BoxRect | null>(null);
  const [hoveredRect, setHoveredRect] = React.useState<BoxRect | null>(null);

  React.useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const handleLoad = () => {
      const doc = iframe.contentDocument;
      if (!doc) return;
      doc.body.style.margin = "0";
      doc.body.style.padding = "32px";
      doc.body.style.minHeight = "720px";
      doc.body.style.boxSizing = "border-box";
      doc.body.style.fontFamily = "Inter, system-ui, sans-serif";
      setMountNode(doc.body);
    };

    if (iframe.contentDocument?.readyState === "complete") {
      handleLoad();
    } else {
      iframe.addEventListener("load", handleLoad);
      return () => iframe.removeEventListener("load", handleLoad);
    }
  }, []);

  // Measure overlay rects via ResizeObserver + scroll
  const measureOverlay = React.useCallback(() => {
    if (!mountNode) return;

    const getRect = (id: string | null): BoxRect | null => {
      if (!id) return null;
      const el = mountNode.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
        label: el.getAttribute("data-node-type") ?? "node",
      };
    };

    setSelectedRect(getRect(selectedId));
    setHoveredRect(hoveredId && hoveredId !== selectedId ? getRect(hoveredId) : null);
  }, [mountNode, selectedId, hoveredId]);

  React.useEffect(() => {
    measureOverlay();
    if (!mountNode) return;
    const ro = new ResizeObserver(() => measureOverlay());
    ro.observe(mountNode);
    const win = mountNode.ownerDocument.defaultView;
    win?.addEventListener("scroll", measureOverlay, true);
    return () => {
      ro.disconnect();
      win?.removeEventListener("scroll", measureOverlay, true);
    };
  }, [mountNode, measureOverlay, page, activeBreakpoint]);

  // Keyboard shortcuts
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (editingTextId) {
        if (e.key === "Escape") {
          e.preventDefault();
          setEditingTextId(null);
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && selectedId) {
        e.preventDefault();
        duplicateBlock(selectedId);
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        const activeTag = document.activeElement?.tagName;
        if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") return;
        e.preventDefault();
        removeBlock(selectedId);
        return;
      }

      if (e.key === "Escape") {
        selectNode(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingTextId, selectedId, setEditingTextId, selectNode, removeBlock, duplicateBlock, undo, redo]);

  // Click / hover / double-click delegation inside the iframe
  React.useEffect(() => {
    if (!mountNode) return;

    const findNodeEl = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof HTMLElement)) return null;
      return target.closest<HTMLElement>("[data-node-id]");
    };

    const onClick = (e: MouseEvent) => {
      const el = findNodeEl(e.target);
      if (!el) {
        // Clicked on empty body — focus the main editable html/text node
        const fallback =
          mountNode.querySelector<HTMLElement>('[data-node-type="html"]') ??
          mountNode.querySelector<HTMLElement>('[data-node-type="text"]');
        if (fallback) {
          const id = fallback.getAttribute("data-node-id");
          if (id) selectNode(id);
          if (fallback.getAttribute("data-node-type") === "html") {
            fallback.setAttribute("contenteditable", "true");
            fallback.style.outline = "none";
            fallback.style.minHeight = "640px";
            fallback.focus();
          }
        }
        return;
      }
      const nodeId = el.getAttribute("data-node-id");
      const nodeType = el.getAttribute("data-node-type");
      if (nodeId) {
        selectNode(nodeId);
        if (nodeType === "text") {
          setEditingTextId(nodeId);
        } else if (nodeType === "html") {
          el.setAttribute("contenteditable", "true");
          el.style.outline = "none";
          el.style.minHeight = "640px";
          el.focus();
        }
      }
    };

    const onInput = (e: Event) => {
      const el = findNodeEl(e.target);
      if (!el) return;
      const nodeId = el.getAttribute("data-node-id");
      const nodeType = el.getAttribute("data-node-type");
      if (nodeId && nodeType === "html") {
        updateBlockProps(nodeId, { html: el.innerHTML });
      }
    };

    const onMouseOver = (e: MouseEvent) => {
      const el = findNodeEl(e.target);
      hoverNode(el?.getAttribute("data-node-id") ?? null);
    };

    const onMouseOut = () => hoverNode(null);

    const onDoubleClick = (e: MouseEvent) => {
      const el = findNodeEl(e.target);
      if (!el) return;
      const nodeId = el.getAttribute("data-node-id");
      const nodeType = el.getAttribute("data-node-type");
      if (nodeId && nodeType === "text") {
        e.stopPropagation();
        setEditingTextId(nodeId);
      }
    };

    mountNode.addEventListener("click", onClick);
    mountNode.addEventListener("input", onInput);
    mountNode.addEventListener("mouseover", onMouseOver);
    mountNode.addEventListener("mouseout", onMouseOut);
    mountNode.addEventListener("dblclick", onDoubleClick);

    return () => {
      mountNode.removeEventListener("click", onClick);
      mountNode.removeEventListener("input", onInput);
      mountNode.removeEventListener("mouseover", onMouseOver);
      mountNode.removeEventListener("mouseout", onMouseOut);
      mountNode.removeEventListener("dblclick", onDoubleClick);
    };
  }, [mountNode, selectNode, hoverNode, setEditingTextId, updateBlockProps]);

  // Mount Tiptap adapter inline when editingTextId is set
  React.useEffect(() => {
    if (!mountNode || !editingTextId) {
      adapterRef.current?.destroy();
      adapterRef.current = null;
      return;
    }

    const node = findNode(page.root, editingTextId);
    if (!node || node.type !== "text") return;

    const el = mountNode.querySelector<HTMLElement>(`[data-node-id="${editingTextId}"]`);
    if (!el) return;

    const originalHtml = el.innerHTML;
    el.innerHTML = "";
    const adapter = createTiptapTextAdapter();
    adapterRef.current = adapter;

    adapter.mount({
      element: el,
      initialContent: node.props.content,
      onChange: (doc) => updateTextContent(editingTextId, doc),
      onBlur: () => setEditingTextId(null),
    });

    return () => {
      adapter.destroy();
      adapterRef.current = null;
      if (el.isConnected) el.innerHTML = originalHtml;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingTextId, mountNode]);

  const exported = React.useMemo(
    () => (viewMode === "html" ? exportPage(page) : null),
    [viewMode, page],
  );

  if (viewMode === "html" && exported) {
    return (
      <div className="flex flex-1 flex-col gap-3 overflow-auto bg-slate-950 p-6 font-mono text-xs text-slate-200">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Exported HTML
        </div>
        <pre className="overflow-auto rounded-lg border border-slate-800 bg-slate-900 p-4 whitespace-pre-wrap">
          {exported.html}
        </pre>
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Exported CSS
        </div>
        <pre className="overflow-auto rounded-lg border border-slate-800 bg-slate-900 p-4 whitespace-pre-wrap">
          {exported.css}
        </pre>
      </div>
    );
  }

  const width = BREAKPOINT_WIDTHS[activeBreakpoint];

  const runFormat = (
    tiptapCmd: Parameters<TextEditorAdapter["exec"]>[0] | null,
    docCmd: string,
    docVal?: string,
  ) => {
    if (editingTextId && tiptapCmd && adapterRef.current) {
      adapterRef.current.exec(tiptapCmd);
      return;
    }
    const doc = iframeRef.current?.contentDocument;
    if (!doc) return;
    doc.execCommand(docCmd, false, docVal);
    const htmlEl = doc.body.querySelector<HTMLElement>('[data-node-type="html"]');
    const id = htmlEl?.getAttribute("data-node-id");
    if (htmlEl && id) {
      updateBlockProps(id, { html: htmlEl.innerHTML });
    }
  };

  return (
    <div className="relative flex flex-1 flex-col items-center overflow-auto bg-slate-100 p-6 pt-0 dark:bg-slate-950">
      <div className="sticky top-0 z-30 mb-4 flex w-full flex-wrap items-center justify-center gap-1 border-b border-slate-200 bg-white px-3 py-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            undo();
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Undo"
        >
          <Undo2 className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            redo();
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Redo"
        >
          <Redo2 className="size-3.5" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <select
          aria-label="Font family"
          defaultValue="Calibri"
          onChange={(e) => runFormat(null, "fontName", e.target.value)}
          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="Calibri">Calibri</option>
          <option value="Inter">Inter</option>
          <option value="Arial">Arial</option>
          <option value="Georgia">Georgia</option>
          <option value="monospace">Monospace</option>
        </select>
        <select
          aria-label="Font size"
          defaultValue="3"
          onChange={(e) => runFormat(null, "fontSize", e.target.value)}
          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="2">Small</option>
          <option value="3">Normal</option>
          <option value="4">Large</option>
          <option value="5">X-Large</option>
        </select>
        <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat({ type: "setParagraph" }, "formatBlock", "p");
          }}
          className="rounded px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
          title="Paragraph (<p>)"
        >
          Normal
        </button>
        {([1, 2, 3] as const).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              runFormat({ type: "setHeading", level: lvl }, "formatBlock", `h${lvl}`);
            }}
            className="rounded px-1.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title={`Heading ${lvl}`}
          >
            H{lvl}
          </button>
        ))}
        <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat({ type: "toggleBold" }, "bold");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Bold"
        >
          <Bold className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat({ type: "toggleItalic" }, "italic");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Italic"
        >
          <Italic className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat({ type: "toggleUnderline" }, "underline");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Underline"
        >
          <Underline className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat({ type: "toggleStrike" }, "strikeThrough");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Strikethrough"
        >
          <Strikethrough className="size-3.5" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat(null, "insertUnorderedList");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Bullet List"
        >
          <List className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat(null, "insertOrderedList");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Numbered List"
        >
          <ListOrdered className="size-3.5" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat(null, "justifyLeft");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Align Left"
        >
          <AlignLeft className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat(null, "justifyCenter");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Align Center"
        >
          <AlignCenter className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat(null, "justifyRight");
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Align Right"
        >
          <AlignRight className="size-3.5" />
        </button>
        <div className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            const url = window.prompt("Enter link URL:");
            if (url) runFormat(null, "createLink", url);
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Insert Link"
        >
          <Link2 className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            const url = window.prompt("Enter image URL:");
            if (url) runFormat(null, "insertImage", url);
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Insert Image"
        >
          <ImagePlus className="size-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            runFormat(
              null,
              "insertHTML",
              '<table style="width:100%;border-collapse:collapse;margin:8px 0;"><tr><th style="border:1px solid #cbd5e1;padding:6px;">Header 1</th><th style="border:1px solid #cbd5e1;padding:6px;">Header 2</th></tr><tr><td style="border:1px solid #cbd5e1;padding:6px;">Cell 1</td><td style="border:1px solid #cbd5e1;padding:6px;">Cell 2</td></tr></table>',
            );
          }}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Insert Table"
        >
          <Table className="size-3.5" />
        </button>
        <input
          type="color"
          aria-label="Text color"
          defaultValue="#0f172a"
          onChange={(e) => runFormat(null, "foreColor", e.target.value)}
          className="size-5 cursor-pointer rounded border-0 bg-transparent p-0"
          title="Text Color"
        />
      </div>

      <div
        className="relative origin-top bg-white shadow-sm ring-1 ring-slate-200 transition-all dark:ring-slate-800"
        style={{
          width: activeBreakpoint === "desktop" ? "100%" : `${width}px`,
          maxWidth: activeBreakpoint === "desktop" ? "820px" : "100%",
          transform: `scale(${zoom})`,
          minHeight: "720px",
        }}
      >
        <iframe
          ref={iframeRef}
          title="Page Builder Canvas"
          srcDoc="<!DOCTYPE html><html><head></head><body></body></html>"
          className="h-[800px] w-full border-0 bg-white"
        />
        {mountNode
          ? createPortal(<PageRenderer page={page} breakpoint={activeBreakpoint} />, mountNode)
          : null}

        {/* Overlay layer above the iframe */}
        {hoveredRect ? (
          <div
            className="pointer-events-none absolute z-20 border border-dashed border-blue-400"
            style={{
              left: hoveredRect.left,
              top: hoveredRect.top,
              width: hoveredRect.width,
              height: hoveredRect.height,
            }}
          />
        ) : null}

        {selectedRect && !editingTextId ? (
          <div
            className="pointer-events-none absolute z-20 border-2 border-blue-600"
            style={{
              left: selectedRect.left,
              top: selectedRect.top,
              width: selectedRect.width,
              height: selectedRect.height,
            }}
          >
            <span className="absolute -top-5 left-0 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium uppercase text-white">
              {selectedRect.label}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
