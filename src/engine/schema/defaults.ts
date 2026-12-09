import { textDocument, paragraph } from "./text-document";
import type { BlockType, Node, NodeStyles } from "./types";

const emptyStyles = (): NodeStyles => ({ desktop: {} });

export function defaultNode(type: BlockType, id: string): Node {
  switch (type) {
    case "root":
      return { id, type, props: {}, styles: emptyStyles(), children: [] };
    case "section":
      return {
        id,
        type,
        props: { tag: "section" },
        styles: { desktop: { padding: "48px 24px", width: "100%" } },
        children: [],
      };
    case "container":
      return {
        id,
        type,
        props: {
          layout: "flex",
          direction: "column",
          wrap: false,
          gap: "16px",
          align: "stretch",
          justify: "flex-start",
          columns: 2,
        },
        styles: emptyStyles(),
        children: [],
      };
    case "text":
      return {
        id,
        type,
        props: { content: textDocument([paragraph("Text")]) },
        styles: emptyStyles(),
        children: [],
      };
    case "image":
      return {
        id,
        type,
        props: { src: "", alt: "" },
        styles: { desktop: { width: "100%" } },
        children: [],
      };
    case "button":
      return {
        id,
        type,
        props: { label: "Button", href: "" },
        styles: { desktop: { padding: "10px 16px", borderRadius: "8px" } },
        children: [],
      };
    case "spacer":
      return { id, type, props: { size: "32px" }, styles: emptyStyles(), children: [] };
    case "html":
      return { id, type, props: { html: "" }, styles: emptyStyles(), children: [] };
  }
}
