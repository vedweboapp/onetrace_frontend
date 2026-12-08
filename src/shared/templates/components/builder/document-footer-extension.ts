import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { DocumentFooterNodeView } from "./document-footer-node-view";

export interface DocumentFooterAttributes {
  copyToWhole?: boolean;
  isGlobalFooter?: boolean;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    documentFooter: {
      insertDocumentFooter: (options?: DocumentFooterAttributes) => ReturnType;
    };
  }
}

export const DocumentFooterExtension = Node.create({
  name: "documentFooter",
  group: "block",
  content: "block*",
  draggable: true,
  selectable: true,
  isolating: true,

  addAttributes() {
    return {
      copyToWhole: {
        default: false,
        parseHTML: (el) => el.getAttribute("data-copy-to-whole") === "true",
        renderHTML: (attrs) => ({
          "data-copy-to-whole": attrs.copyToWhole ? "true" : "false",
        }),
      },
      isGlobalFooter: {
        default: false,
        parseHTML: (el) => el.getAttribute("data-is-global-footer") === "true",
        renderHTML: (attrs) =>
          attrs.isGlobalFooter ? { "data-is-global-footer": "true" } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: "footer[data-document-footer]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "footer",
      mergeAttributes(HTMLAttributes, {
        "data-document-footer": "true",
        class: "document-footer-block",
        style:
          "display:block; width:100%; padding-top:16px; margin-top:0; border-top:1px solid #cbd5e1; box-sizing:border-box; break-inside:avoid; page-break-inside:avoid;",
      }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DocumentFooterNodeView);
  },

  addCommands() {
    return {
      insertDocumentFooter:
        (options?: DocumentFooterAttributes) =>
        ({ chain }) =>
          chain()
            .insertContent({
              type: this.name,
              attrs: options || {},
              content: [{ type: "paragraph" }],
            })
            .run(),
    };
  },
});
