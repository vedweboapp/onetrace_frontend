import type { BlockType } from "./types";

export type PropField =
  | { key: string; kind: "string"; label: string }
  | { key: string; kind: "number"; label: string; min?: number; max?: number }
  | { key: string; kind: "boolean"; label: string }
  | { key: string; kind: "enum"; label: string; options: readonly string[] }
  | { key: string; kind: "text"; label: string };

export const PROP_SCHEMAS: { [T in BlockType]: readonly PropField[] } = {
  root: [],
  section: [
    { key: "tag", kind: "enum", label: "Tag", options: ["section", "header", "footer", "main"] },
  ],
  container: [
    { key: "layout", kind: "enum", label: "Layout", options: ["flex", "grid"] },
    { key: "direction", kind: "enum", label: "Direction", options: ["row", "column"] },
    { key: "wrap", kind: "boolean", label: "Wrap" },
    { key: "gap", kind: "string", label: "Gap" },
    {
      key: "align",
      kind: "enum",
      label: "Align",
      options: ["flex-start", "center", "flex-end", "stretch"],
    },
    {
      key: "justify",
      kind: "enum",
      label: "Justify",
      options: ["flex-start", "center", "flex-end", "space-between", "space-around"],
    },
    { key: "columns", kind: "number", label: "Columns", min: 1, max: 12 },
  ],
  text: [{ key: "content", kind: "text", label: "Content" }],
  image: [
    { key: "src", kind: "string", label: "Source" },
    { key: "alt", kind: "string", label: "Alt text" },
  ],
  button: [
    { key: "label", kind: "string", label: "Label" },
    { key: "href", kind: "string", label: "Link" },
  ],
  spacer: [{ key: "size", kind: "string", label: "Size" }],
  html: [{ key: "html", kind: "string", label: "HTML" }],
};
