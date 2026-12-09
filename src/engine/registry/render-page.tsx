import { cloneElement, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { allowedChildTypes } from "../schema/constraints";
import { PROP_SCHEMAS } from "../schema/prop-schema";
import { resolveStyles } from "../schema/resolve-styles";
import type {
  BlockType,
  Breakpoint,
  Css,
  Node,
  Page,
  TextBlockNode,
  TextInline,
  TextMark,
} from "../schema/types";

export type BlockDefinition = {
  type: BlockType;
  propSchema: (typeof PROP_SCHEMAS)[BlockType];
  allowedChildTypes: readonly BlockType[];
  render: (ctx: RenderContext) => ReactElement;
};

type RenderContext = {
  node: Node;
  breakpoint: Breakpoint;
  children: ReactNode;
};

function toStyle(css: Css, layout?: CSSProperties): CSSProperties {
  return { boxSizing: "border-box", ...layout, ...css };
}

function renderSection(ctx: RenderContext): ReactElement {
  if (ctx.node.type !== "section") throw new Error("Expected section");
  const Tag = ctx.node.props.tag;
  return <Tag style={toStyle(styleFrom(ctx), { width: "100%" })}>{ctx.children}</Tag>;
}

function renderContainer(ctx: RenderContext): ReactElement {
  if (ctx.node.type !== "container") throw new Error("Expected container");
  const props = ctx.node.props;
  const layout: CSSProperties =
    props.layout === "grid"
      ? {
          display: "grid",
          gridTemplateColumns: `repeat(${props.columns}, minmax(0, 1fr))`,
          gap: props.gap,
          alignItems: props.align,
          justifyContent: props.justify,
        }
      : {
          display: "flex",
          flexDirection: props.direction,
          flexWrap: props.wrap ? "wrap" : "nowrap",
          gap: props.gap,
          alignItems: props.align,
          justifyContent: props.justify,
        };
  return <div style={toStyle(styleFrom(ctx), layout)}>{ctx.children}</div>;
}

function renderText(ctx: RenderContext): ReactElement {
  if (ctx.node.type !== "text") throw new Error("Expected text");
  return (
    <div style={toStyle(styleFrom(ctx))}>
      {ctx.node.props.content.content.map((block, index) => (
        <TextBlockView key={index} block={block} />
      ))}
    </div>
  );
}

function renderImage(ctx: RenderContext): ReactElement {
  if (ctx.node.type !== "image") throw new Error("Expected image");
  const style = toStyle(styleFrom(ctx), { display: "block", maxWidth: "100%" });
  if (!ctx.node.props.src) {
    return (
      <div
        style={{
          ...style,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#475569",
          fontSize: "14px",
        }}
      >
        {ctx.node.props.alt || "Image"}
      </div>
    );
  }
  return (
    // User content can point at any allowed URL, which next/image cannot whitelist here.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={ctx.node.props.src} alt={ctx.node.props.alt} style={style} />
  );
}

function renderButton(ctx: RenderContext): ReactElement {
  if (ctx.node.type !== "button") throw new Error("Expected button");
  const style = toStyle(styleFrom(ctx), {
    display: "inline-block",
    textDecoration: "none",
    border: "none",
    cursor: "pointer",
    font: "inherit",
  });
  if (ctx.node.props.href) {
    return (
      <a href={ctx.node.props.href} style={style}>
        {ctx.node.props.label}
      </a>
    );
  }
  return (
    <button type="button" style={style}>
      {ctx.node.props.label}
    </button>
  );
}

function renderSpacer(ctx: RenderContext): ReactElement {
  if (ctx.node.type !== "spacer") throw new Error("Expected spacer");
  return <div style={toStyle(styleFrom(ctx), { width: "100%", height: ctx.node.props.size })} />;
}

function renderHtml(ctx: RenderContext): ReactElement {
  if (ctx.node.type !== "html") throw new Error("Expected html");
  return (
    <div
      style={toStyle(styleFrom(ctx))}
      dangerouslySetInnerHTML={{ __html: ctx.node.props.html }}
    />
  );
}

function renderRoot(ctx: RenderContext): ReactElement {
  return <div style={toStyle(styleFrom(ctx))}>{ctx.children}</div>;
}

function styleFrom(ctx: RenderContext): Css {
  return resolveStyles(ctx.node.styles, ctx.breakpoint);
}

function TextBlockView({ block }: { block: TextBlockNode }) {
  switch (block.type) {
    case "paragraph":
      return (
        <p style={{ margin: "0 0 12px" }}>
          <InlineRuns content={block.content} />
        </p>
      );
    case "heading": {
      const Tag = `h${block.attrs.level}` as const;
      const size = block.attrs.level === 1 ? "2.5rem" : block.attrs.level === 2 ? "1.75rem" : "1.25rem";
      return (
        <Tag style={{ margin: "0 0 12px", fontSize: size, lineHeight: 1.2, fontWeight: 700 }}>
          <InlineRuns content={block.content} />
        </Tag>
      );
    }
    case "bulletList":
      return (
        <ul style={{ margin: "0 0 12px", paddingLeft: "1.25rem" }}>
          {block.content.map((item, index) => (
            <li key={index}>
              {item.content.map((paragraph, paragraphIndex) => (
                <InlineRuns key={paragraphIndex} content={paragraph.content} />
              ))}
            </li>
          ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol style={{ margin: "0 0 12px", paddingLeft: "1.25rem" }}>
          {block.content.map((item, index) => (
            <li key={index}>
              {item.content.map((paragraph, paragraphIndex) => (
                <InlineRuns key={paragraphIndex} content={paragraph.content} />
              ))}
            </li>
          ))}
        </ol>
      );
    case "blockquote":
      return (
        <blockquote style={{ margin: "0 0 12px", paddingLeft: "12px", borderLeft: "3px solid currentColor" }}>
          {block.content.map((child, index) => (
            <TextBlockView key={index} block={child} />
          ))}
        </blockquote>
      );
    case "horizontalRule":
      return <hr style={{ border: 0, borderTop: "1px solid currentColor", margin: "16px 0" }} />;
  }
}

function InlineRuns({ content }: { content: TextInline[] | undefined }) {
  if (!content) return null;
  return content.map((inline, index) =>
    inline.type === "hardBreak" ? <br key={index} /> : <MarkedText key={index} text={inline.text} marks={inline.marks} />,
  );
}

function MarkedText({ text, marks }: { text: string; marks?: TextMark[] }) {
  let body: ReactNode = text;
  for (const mark of marks ?? []) {
    if (mark.type === "bold") body = <strong>{body}</strong>;
    else if (mark.type === "italic") body = <em>{body}</em>;
    else if (mark.type === "underline") body = <u>{body}</u>;
    else if (mark.type === "strike") body = <s>{body}</s>;
    else if (mark.type === "code") body = <code>{body}</code>;
    else body = <a href={mark.attrs.href}>{body}</a>;
  }
  return <>{body}</>;
}

export const blockRegistry: { [T in BlockType]: BlockDefinition } = {
  root: { type: "root", propSchema: PROP_SCHEMAS.root, allowedChildTypes: allowedChildTypes("root"), render: renderRoot },
  section: { type: "section", propSchema: PROP_SCHEMAS.section, allowedChildTypes: allowedChildTypes("section"), render: renderSection },
  container: { type: "container", propSchema: PROP_SCHEMAS.container, allowedChildTypes: allowedChildTypes("container"), render: renderContainer },
  text: { type: "text", propSchema: PROP_SCHEMAS.text, allowedChildTypes: allowedChildTypes("text"), render: renderText },
  image: { type: "image", propSchema: PROP_SCHEMAS.image, allowedChildTypes: allowedChildTypes("image"), render: renderImage },
  button: { type: "button", propSchema: PROP_SCHEMAS.button, allowedChildTypes: allowedChildTypes("button"), render: renderButton },
  spacer: { type: "spacer", propSchema: PROP_SCHEMAS.spacer, allowedChildTypes: allowedChildTypes("spacer"), render: renderSpacer },
  html: { type: "html", propSchema: PROP_SCHEMAS.html, allowedChildTypes: allowedChildTypes("html"), render: renderHtml },
};

export function getBlock(type: BlockType): BlockDefinition {
  return blockRegistry[type];
}

export function NodeView({ node, breakpoint }: { node: Node; breakpoint: Breakpoint }) {
  const children = node.children.map((child) => <NodeView key={child.id} node={child} breakpoint={breakpoint} />);
  const element = blockRegistry[node.type].render({ node, breakpoint, children });
  return cloneElement(element as ReactElement<Record<string, unknown>>, {
    id: node.id,
    "data-node-id": node.id,
    "data-node-type": node.type,
  });
}

export function PageRenderer({ page, breakpoint = "desktop" }: { page: Page; breakpoint?: Breakpoint }) {
  return <NodeView node={page.root} breakpoint={breakpoint} />;
}
