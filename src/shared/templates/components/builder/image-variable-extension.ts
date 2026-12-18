import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { ImageVariableNodeView } from "./image-variable-node-view";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    imageVariable: {
      insertImageVariable: (options: {
        imageKey: string;
        width?: string;
        scale?: number | string;
        alignment?: string;
        rotate?: number;
        flipH?: boolean;
      }) => ReturnType;
    };
  }
}

export const ImageVariableExtension = Node.create({
  name: "imageVariable",
  group: "inline",
  atom: true,
  draggable: true,
  priority: 1000,
  selectable: true,
  inline: true,

  addAttributes() {
    return {
      imageKey: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-key") ||
          element.getAttribute("data-image-key") ||
          "",
        renderHTML: (attributes) => ({
          "data-key": attributes.imageKey || "",
        }),
      },
      width: {
        default: "360px",
        parseHTML: (element) =>
          element.getAttribute("data-width") ||
          element.style.width ||
          "360px",
        renderHTML: (attributes) => ({
          "data-width": attributes.width || "360px",
        }),
      },
      height: {
        default: "auto",
        parseHTML: (element) =>
          element.getAttribute("data-height") ||
          element.style.height ||
          "auto",
        renderHTML: (attributes) => ({
          "data-height": attributes.height || "auto",
        }),
      },
      scale: {
        default: 1,
        parseHTML: (element) => {
          const val = element.getAttribute("data-scale");
          return val ? Number(val) : 1;
        },
        renderHTML: (attributes) => ({
          "data-scale": String(attributes.scale ?? 1),
        }),
      },
      alignment: {
        default: "left",
        parseHTML: (element) =>
          element.getAttribute("data-alignment") || "left",
        renderHTML: (attributes) => ({
          "data-alignment": attributes.alignment || "left",
        }),
      },
      rotate: {
        default: 0,
        parseHTML: (element) =>
          Number(element.getAttribute("data-rotate")) || 0,
        renderHTML: (attributes) => ({
          "data-rotate": String(attributes.rotate || 0),
        }),
      },
      flipH: {
        default: false,
        parseHTML: (element) => element.getAttribute("data-flip-h") === "true",
        renderHTML: (attributes) => ({
          "data-flip-h": String(Boolean(attributes.flipH)),
        }),
      },
    };
  },

  parseHTML() {
    return [
      { tag: "img[data-image-variable]" },
      { tag: "div[data-image-variable]" },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const key = HTMLAttributes["data-key"] || "";
    const width = HTMLAttributes["data-width"] || "360px";
    const height = HTMLAttributes["data-height"] || "auto";
    const scale = HTMLAttributes["data-scale"] || "1";
    const alignment = HTMLAttributes["data-alignment"] || "left";
    const rotate = Number(HTMLAttributes["data-rotate"]) || 0;
    const flipH =
      HTMLAttributes["data-flip-h"] === "true" ||
      HTMLAttributes["data-flip-h"] === true;

    const alignMargin =
      alignment === "center"
        ? "margin: 0 4px;"
        : alignment === "right"
          ? "margin: 0 0 0 4px;"
          : "margin: 0 4px 0 0;";

    const cleanKey = String(key).replace(/^[<]|>$|^&lt;|&gt;$/g, "").trim();

    return [
      "img",
      mergeAttributes(HTMLAttributes, {
        "data-image-variable": "true",
        "data-key": cleanKey,
        "data-width": width,
        "data-height": height,
        "data-scale": String(scale),
        "data-alignment": alignment,
        "data-rotate": String(rotate),
        "data-flip-h": String(flipH),
        src: `\${${cleanKey}}`,
        alt: cleanKey || "Image variable",
        class: "image-variable-block",
        style: `width: ${width}; height: ${height}; max-width: 100%; display: inline-block; vertical-align: middle; ${alignMargin} box-sizing: border-box; page-break-inside: avoid;`,
      }),
    ];
  },

  addCommands() {
    return {
      insertImageVariable:
        (options) =>
          ({ commands }) => {
            return commands.insertContent({
              type: this.name,
              attrs: {
                imageKey: options.imageKey,
                width: options.width || "360px",
                scale: options.scale ?? 1,
                alignment: options.alignment || "left",
                rotate: options.rotate || 0,
                flipH: Boolean(options.flipH),
              },
            });
          },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageVariableNodeView);
  },
});
