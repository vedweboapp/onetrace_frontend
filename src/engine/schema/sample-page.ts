import { defaultNode } from "./defaults";
import { loadPage } from "./migrate";
import { heading, paragraph, textDocument, textRun } from "./text-document";
import type { ButtonProps, HtmlProps, ImageProps, Node, NodeStyles, SpacerProps } from "./types";
import { PAGE_SCHEMA_VERSION } from "./types";

export const SAMPLE_PAGE_ID = "sample";

function styles(desktop: NodeStyles["desktop"], extra?: Pick<NodeStyles, "tablet" | "mobile">): NodeStyles {
  return { desktop, ...extra };
}

function container(
  id: string,
  children: Node[],
  props: Partial<Extract<Node, { type: "container" }>["props"]> = {},
  desktop: NodeStyles["desktop"] = {},
): Node {
  const base = defaultNode("container", id);
  if (base.type !== "container") throw new Error("Expected container");
  return { ...base, props: { ...base.props, ...props }, styles: styles(desktop), children };
}

function text(id: string, content: Parameters<typeof textDocument>[0], desktop: NodeStyles["desktop"] = {}): Node {
  const base = defaultNode("text", id);
  if (base.type !== "text") throw new Error("Expected text");
  return { ...base, props: { content: textDocument(content) }, styles: styles(desktop) };
}

function button(id: string, props: ButtonProps, desktop: NodeStyles["desktop"]): Node {
  const base = defaultNode("button", id);
  if (base.type !== "button") throw new Error("Expected button");
  return { ...base, props, styles: styles(desktop) };
}

function image(id: string, props: ImageProps, desktop: NodeStyles["desktop"]): Node {
  const base = defaultNode("image", id);
  if (base.type !== "image") throw new Error("Expected image");
  return { ...base, props, styles: styles(desktop) };
}

function spacer(id: string, props: SpacerProps): Node {
  const base = defaultNode("spacer", id);
  if (base.type !== "spacer") throw new Error("Expected spacer");
  return { ...base, props };
}

function html(id: string, props: HtmlProps, desktop: NodeStyles["desktop"]): Node {
  const base = defaultNode("html", id);
  if (base.type !== "html") throw new Error("Expected html");
  return { ...base, props, styles: styles(desktop) };
}

function section(id: string, children: Node[], desktop: NodeStyles["desktop"]): Node {
  const base = defaultNode("section", id);
  if (base.type !== "section") throw new Error("Expected section");
  return { ...base, styles: styles(desktop), children };
}

const hero = section(
  "hero",
  [
    container(
      "hero-inner",
      [
        text("hero-title", [heading(1, "Pages that reflow as you build")]),
        text("hero-body", [
          paragraph(
            "The page tree is the source of truth. ",
            textRun("Neighbours shift aside", [{ type: "bold" }]),
            " when a block is inserted, moved, or removed.",
          ),
        ]),
        button("hero-button", { label: "See the layout", href: "#layout" }, {
          backgroundColor: "#2563eb",
          color: "#ffffff",
          padding: "12px 20px",
          borderRadius: "8px",
          fontWeight: 600,
        }),
      ],
      { align: "center", gap: "16px" },
      { maxWidth: "720px", margin: "0 auto", width: "100%" },
    ),
  ],
  {
    padding: "80px 24px",
    backgroundColor: "#0f172a",
    color: "#f8fafc",
    textAlign: "center",
    width: "100%",
  },
);

const cardStyle: NodeStyles["desktop"] = {
  flex: "1 1 240px",
  minWidth: "220px",
  padding: "24px",
  backgroundColor: "#f8fafc",
  border: "1px solid #e2e8f0",
  borderRadius: "12px",
};

const layout = section(
  "layout",
  [
    container(
      "layout-inner",
      [
        text("layout-title", [heading(2, "Flow, not free-form")], { textAlign: "left" }),
        text("layout-intro", [
          paragraph("Containers are flex or grid. Children stay in normal flow, including when the row wraps."),
        ]),
        container(
          "layout-row",
          [
            container("card-flow", [
              text("card-flow-title", [heading(3, "Direction")]),
              text("card-flow-body", [
                {
                  type: "bulletList",
                  content: [
                    { type: "listItem", content: [paragraph("Row places blocks side by side")] },
                    { type: "listItem", content: [paragraph("Column stacks them")] },
                    { type: "listItem", content: [paragraph("Wrap lets a row break onto the next line")] },
                  ],
                },
              ]),
            ], { gap: "8px" }, cardStyle),
            container("card-nest", [
              text("card-nest-title", [heading(3, "Nesting")]),
              text("card-nest-body", [
                paragraph("A container can hold more containers. Sections stay on the page root."),
              ]),
            ], { gap: "8px" }, cardStyle),
            container(
              "card-media",
              [
                image("card-image", { src: "", alt: "Image placeholder" }, {
                  width: "100%",
                  minHeight: "120px",
                  backgroundColor: "#e2e8f0",
                  borderRadius: "8px",
                }),
                text("card-media-body", [paragraph("Images keep an alt string even when the source is empty.")]),
              ],
              { gap: "12px" },
              cardStyle,
            ),
          ],
          { direction: "row", wrap: true, gap: "20px", align: "stretch" },
        ),
      ],
      { gap: "24px" },
      { maxWidth: "1080px", margin: "0 auto", width: "100%" },
    ),
  ],
  { padding: "64px 24px", backgroundColor: "#ffffff", color: "#0f172a", width: "100%" },
);

const notes = section(
  "notes",
  [
    container(
      "notes-inner",
      [
        spacer("notes-spacer", { size: "8px" }),
        text("notes-copy", [
          heading(3, "Stored as JSON"),
          paragraph("Custom HTML is kept as a string. This preview escapes it until the publish step sanitizes it."),
        ]),
        html("notes-html", { html: "<p>Custom HTML block</p>" }, {
          padding: "12px 16px",
          backgroundColor: "#f1f5f9",
          borderRadius: "8px",
          fontFamily: "ui-monospace, monospace",
          fontSize: "14px",
        }),
      ],
      { gap: "16px" },
      { maxWidth: "720px", margin: "0 auto", width: "100%" },
    ),
  ],
  { padding: "24px 24px 80px", backgroundColor: "#ffffff", color: "#0f172a", width: "100%" },
);

const rootBase = defaultNode("root", "root");

export const samplePage = loadPage({
  id: SAMPLE_PAGE_ID,
  version: PAGE_SCHEMA_VERSION,
  meta: { title: "Sample page", slug: "sample" },
  root: {
    ...rootBase,
    styles: styles({
      backgroundColor: "#ffffff",
      color: "#0f172a",
      minHeight: "100vh",
      fontFamily: "Inter, sans-serif",
      fontSize: "16px",
      lineHeight: "1.5",
    }),
    children: [hero, layout, notes],
  },
});
