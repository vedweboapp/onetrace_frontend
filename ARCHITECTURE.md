# Page Builder Architecture

## 1. Overview
The page builder engine lives in `src/engine/` and the editor UI lives in `src/editor/`, embedded inside the Template Builder (`src/shared/templates/components/builder/templates-editor.tsx`).

The JSON `Page` tree (`src/engine/schema/types.ts`) is the single source of truth. Both the editor canvas and the preview/published site share the same `PageRenderer` and `blockRegistry` (`src/engine/registry/render-page.tsx`).

## 2. Editor-to-Iframe Communication
- `IframeCanvas` (`src/editor/canvas/iframe-canvas.tsx`) renders an `<iframe>` with an isolated `srcDoc` document.
- Once loaded, `PageRenderer` is mounted into `iframe.contentDocument.body` via React `createPortal`.
- Because both the parent editor and the portaled React tree share the same React root and Zustand store (`src/editor/store/editor-store.ts`), state updates (`page`, `activeBreakpoint`, `zoom`, `selectedId`) propagate synchronously without `postMessage` serialization overhead.
- Pointer events (`click`, `mouseover`, `mouseout`, `dblclick`) are delegated on `iframe.contentDocument.body` using `[data-node-id]` and `[data-node-type]` attributes attached by `NodeView`.

## 3. Text Adapter Boundary
- `src/engine/text/adapter.ts` defines the pure TypeScript `TextEditorAdapter` interface (`mount`, `getContent`, `setContent`, `exec`, `canUndo`, `canRedo`, `destroy`).
- `src/engine/text/adapters/tiptap/index.ts` is the **only** module allowed to import `@tiptap/*`. No Tiptap types leak outside this folder.
- Double-clicking a `text` block in `IframeCanvas` mounts `TiptapTextAdapter` inline on the node's DOM element and syncs `TextDocument` JSON back to `useEditorStore.updateTextContent`.

## 4. Flow Layout & Reflow (M4+)
- Containers default to `flex` or `grid` flow layout; children shift naturally when nodes are inserted, moved, or removed.
