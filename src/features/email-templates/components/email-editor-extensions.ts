import { Extension, Node, mergeAttributes } from "@tiptap/core";
import Image from "@tiptap/extension-image";

export type EmailAlign = "left" | "center" | "right";

export function normalizeAlign(value: unknown): EmailAlign {
  return value === "center" || value === "right" ? value : "left";
}

function imageMargin(align: EmailAlign): string {
  if (align === "center") return "margin-left: auto; margin-right: auto;";
  if (align === "right") return "margin-left: auto; margin-right: 0;";
  return "margin-left: 0; margin-right: auto;";
}

export const EmailImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "left",
        parseHTML: (el) => normalizeAlign(el.getAttribute("data-align")),
        renderHTML: (attrs) => {
          const align = normalizeAlign(attrs.align);
          return { "data-align": align, style: `display: block; max-width: 100%; height: auto; ${imageMargin(align)}` };
        },
      },
    };
  },
});

export const EmailButton = Node.create({
  name: "emailButton",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,
  addAttributes() {
    return {
      href: { default: "", parseHTML: (el) => el.querySelector("a")?.getAttribute("href") ?? "", rendered: false },
      label: { default: "Button", parseHTML: (el) => el.getAttribute("data-label") || el.textContent || "Button", rendered: false },
      align: { default: "left", parseHTML: (el) => normalizeAlign(el.getAttribute("data-align")), rendered: false },
      bg: { default: "#0f766e", parseHTML: (el) => el.getAttribute("data-bg") || "#0f766e", rendered: false },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-email-button]" }];
  },
  renderHTML({ node }) {
    const align = normalizeAlign(node.attrs.align);
    const bg = /^#[0-9a-f]{3,8}$/i.test(String(node.attrs.bg)) ? String(node.attrs.bg) : "#0f766e";
    const label = String(node.attrs.label || "Button");
    return [
      "div",
      mergeAttributes({
        "data-email-button": "true",
        "data-label": label,
        "data-align": align,
        "data-bg": bg,
        style: `text-align: ${align}; margin: 10px 0;`,
      }),
      [
        "a",
        {
          href: String(node.attrs.href || ""),
          target: "_blank",
          rel: "noopener noreferrer",
          style: `display: inline-block; padding: 10px 20px; border-radius: 6px; background-color: ${bg}; color: #ffffff; font-weight: 600; text-decoration: none;`,
        },
        label,
      ],
    ];
  },
});

export const MAX_INDENT = 8;

export const EmailIndent = Extension.create({
  name: "emailIndent",
  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el) => Math.min(MAX_INDENT, Math.max(0, Number(el.getAttribute("data-indent")) || 0)),
            renderHTML: (attrs) =>
              attrs.indent ? { "data-indent": attrs.indent, style: `margin-left: ${attrs.indent * 24}px` } : {},
          },
        },
      },
    ];
  },
});
