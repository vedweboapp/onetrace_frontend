"use client";

import { create } from "zustand";
import { defaultNode } from "@/engine/schema/defaults";
import { createId } from "@/engine/schema/ids";
import { samplePage } from "@/engine/schema/sample-page";
import type {
  BlockType,
  Breakpoint,
  Css,
  Node,
  Page,
  TextDocument,
} from "@/engine/schema/types";
import {
  duplicateNode,
  insertNode,
  moveNode,
  removeNode,
  updateNode,
} from "@/engine/tree/operations";
import { findNode } from "@/engine/tree/path";

export type LeftPanelTab = "blocks" | "layers" | "variables";
export type EditorViewMode = "render" | "html";

const MAX_HISTORY = 50;

function pushHistory(past: Page[], current: Page): Page[] {
  const next = [...past, current];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export type EditorState = {
  page: Page;
  past: Page[];
  future: Page[];
  selectedId: string | null;
  hoveredId: string | null;
  editingTextId: string | null;
  activeBreakpoint: Breakpoint;
  zoom: number;
  activeLeftTab: LeftPanelTab;
  viewMode: EditorViewMode;
  dirty: boolean;

  setPage: (page: Page) => void;
  selectNode: (id: string | null) => void;
  hoverNode: (id: string | null) => void;
  setEditingTextId: (id: string | null) => void;
  setBreakpoint: (bp: Breakpoint) => void;
  setZoom: (zoom: number) => void;
  setActiveLeftTab: (tab: LeftPanelTab) => void;
  setViewMode: (mode: EditorViewMode) => void;
  markClean: () => void;

  undo: () => void;
  redo: () => void;

  updateTextContent: (nodeId: string, content: TextDocument) => void;
  insertBlock: (type: BlockType, parentId?: string, index?: number) => void;
  removeBlock: (nodeId: string) => void;
  duplicateBlock: (nodeId: string) => void;
  moveBlock: (nodeId: string, parentId: string, index: number) => void;
  updateBlockProps: (nodeId: string, props: Record<string, unknown>) => void;
  updateBlockStyle: (nodeId: string, breakpoint: Breakpoint, css: Partial<Css>) => void;
  resetBreakpointStyle: (nodeId: string, breakpoint: Exclude<Breakpoint, "desktop">, key: keyof Css) => void;
  insertVariableToken: (fieldKey: string) => void;
};

export const useEditorStore = create<EditorState>((set) => ({
  page: samplePage,
  past: [],
  future: [],
  selectedId: null,
  hoveredId: null,
  editingTextId: null,
  activeBreakpoint: "desktop",
  zoom: 1,
  activeLeftTab: "blocks",
  viewMode: "render",
  dirty: false,

  setPage: (page) =>
    set({
      page,
      past: [],
      future: [],
      selectedId: null,
      hoveredId: null,
      editingTextId: null,
      dirty: false,
    }),

  selectNode: (id) => set({ selectedId: id }),
  hoverNode: (id) => set({ hoveredId: id }),
  setEditingTextId: (id) => set({ editingTextId: id }),
  setBreakpoint: (activeBreakpoint) => set({ activeBreakpoint }),
  setZoom: (zoom) => set({ zoom: Math.min(2, Math.max(0.25, zoom)) }),
  setActiveLeftTab: (activeLeftTab) => set({ activeLeftTab }),
  setViewMode: (viewMode) => set({ viewMode }),
  markClean: () => set({ dirty: false }),

  undo: () =>
    set((state) => {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        page: previous,
        past: state.past.slice(0, -1),
        future: [state.page, ...state.future],
        editingTextId: null,
        dirty: true,
      };
    }),

  redo: () =>
    set((state) => {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return {
        page: next,
        past: pushHistory(state.past, state.page),
        future: state.future.slice(1),
        editingTextId: null,
        dirty: true,
      };
    }),

  updateTextContent: (nodeId, content) =>
    set((state) => {
      const target = findNode(state.page.root, nodeId);
      if (!target || target.type !== "text") return state;
      const nextRoot = updateNode(state.page.root, nodeId, {
        props: { content },
      });
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        dirty: true,
      };
    }),

  insertBlock: (type, parentId, index) =>
    set((state) => {
      const targetParentId = parentId ?? state.page.root.id;
      const parent = findNode(state.page.root, targetParentId);
      if (!parent) return state;
      const insertIndex = index ?? parent.children.length;
      const newNode = defaultNode(type, createId());
      const nextRoot = insertNode(state.page.root, targetParentId, insertIndex, newNode);
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        selectedId: newNode.id,
        dirty: true,
      };
    }),

  removeBlock: (nodeId) =>
    set((state) => {
      if (nodeId === state.page.root.id) return state;
      const nextRoot = removeNode(state.page.root, nodeId);
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        selectedId: state.selectedId === nodeId ? null : state.selectedId,
        editingTextId: state.editingTextId === nodeId ? null : state.editingTextId,
        dirty: true,
      };
    }),

  duplicateBlock: (nodeId) =>
    set((state) => {
      if (nodeId === state.page.root.id) return state;
      const nextRoot = duplicateNode(state.page.root, nodeId, createId);
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        dirty: true,
      };
    }),

  moveBlock: (nodeId, parentId, index) =>
    set((state) => {
      const nextRoot = moveNode(state.page.root, nodeId, parentId, index);
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        dirty: true,
      };
    }),

  updateBlockProps: (nodeId, props) =>
    set((state) => {
      const target = findNode(state.page.root, nodeId);
      if (!target) return state;
      const nextRoot = updateNode(state.page.root, nodeId, {
        props: { ...target.props, ...props } as Node["props"],
      });
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        dirty: true,
      };
    }),

  updateBlockStyle: (nodeId, breakpoint, css) =>
    set((state) => {
      const target = findNode(state.page.root, nodeId);
      if (!target) return state;
      const currentBp = target.styles[breakpoint] ?? {};
      const nextStyles = {
        ...target.styles,
        [breakpoint]: { ...currentBp, ...css },
      };
      const nextRoot = updateNode(state.page.root, nodeId, {
        styles: nextStyles,
      });
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        dirty: true,
      };
    }),

  resetBreakpointStyle: (nodeId, breakpoint, key) =>
    set((state) => {
      const target = findNode(state.page.root, nodeId);
      if (!target) return state;
      const bpStyles = { ...(target.styles[breakpoint] ?? {}) };
      delete bpStyles[key];
      const nextRoot = updateNode(state.page.root, nodeId, {
        styles: { ...target.styles, [breakpoint]: bpStyles },
      });
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        dirty: true,
      };
    }),

  insertVariableToken: (fieldKey) =>
    set((state) => {
      const token = `{{${fieldKey}}}`;
      const targetId = state.editingTextId ?? state.selectedId;
      const target = targetId ? findNode(state.page.root, targetId) : null;

      if (target && target.type === "text") {
        const doc = target.props.content;
        const lastBlock = doc.content[doc.content.length - 1];
        const nextContent =
          lastBlock && lastBlock.type === "paragraph"
            ? [
                ...doc.content.slice(0, -1),
                {
                  ...lastBlock,
                  content: [...(lastBlock.content ?? []), { type: "text" as const, text: ` ${token}` }],
                },
              ]
            : [
                ...doc.content,
                {
                  type: "paragraph" as const,
                  content: [{ type: "text" as const, text: token }],
                },
              ];
        const nextRoot = updateNode(state.page.root, target.id, {
          props: { content: { type: "doc", content: nextContent } },
        });
        return {
          page: { ...state.page, root: nextRoot },
          past: pushHistory(state.past, state.page),
          future: [],
          dirty: true,
        };
      }

      // Otherwise insert a new text block with the variable token at root
      const newNode = defaultNode("text", createId());
      if (newNode.type === "text") {
        newNode.props.content = {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: token }] }],
        };
      }
      const nextRoot = insertNode(
        state.page.root,
        state.page.root.id,
        state.page.root.children.length,
        newNode,
      );
      return {
        page: { ...state.page, root: nextRoot },
        past: pushHistory(state.past, state.page),
        future: [],
        selectedId: newNode.id,
        dirty: true,
      };
    }),
}));
