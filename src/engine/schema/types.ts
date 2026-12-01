export const PAGE_SCHEMA_VERSION = 1;

export const BLOCK_TYPES = [
  "root",
  "section",
  "container",
  "text",
  "image",
  "button",
  "spacer",
  "html",
] as const;

/** Blocks a user can insert. `root` exists only as the page root. */
export const LIBRARY_BLOCK_TYPES = [
  "section",
  "container",
  "text",
  "image",
  "button",
  "spacer",
  "html",
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];
export type LibraryBlockType = (typeof LIBRARY_BLOCK_TYPES)[number];
export type Breakpoint = "desktop" | "tablet" | "mobile";

export function isBlockType(value: unknown): value is BlockType {
  return typeof value === "string" && (BLOCK_TYPES as readonly string[]).includes(value);
}

/**
 * Camel-case style bag stored on each node.
 * Export (later) turns these keys into class rules. Values are plain CSS
 * strings so the document stays JSON-serializable.
 */
export type Css = {
  display?: "block" | "flex" | "grid" | "inline-block" | "inline-flex" | "none";
  flexDirection?: "row" | "column" | "row-reverse" | "column-reverse";
  flexWrap?: "nowrap" | "wrap";
  flex?: string;
  gap?: string;
  alignItems?: string;
  justifyContent?: string;
  gridTemplateColumns?: string;
  padding?: string;
  margin?: string;
  width?: string;
  maxWidth?: string;
  minWidth?: string;
  height?: string;
  minHeight?: string;
  backgroundColor?: string;
  color?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string | number;
  lineHeight?: string;
  textAlign?: "left" | "center" | "right" | "justify";
  borderRadius?: string;
  border?: string;
  objectFit?: "cover" | "contain" | "fill" | "none" | "scale-down";
};

export type NodeStyles = {
  desktop: Css;
  tablet?: Css;
  mobile?: Css;
};

export type TextMark =
  | { type: "bold" }
  | { type: "italic" }
  | { type: "underline" }
  | { type: "strike" }
  | { type: "code" }
  | { type: "link"; attrs: { href: string } };

export type TextInline =
  | { type: "text"; text: string; marks?: TextMark[] }
  | { type: "hardBreak" };

export type TextParagraph = { type: "paragraph"; content?: TextInline[] };

export type TextHeading = {
  type: "heading";
  attrs: { level: 1 | 2 | 3 };
  content?: TextInline[];
};

export type TextListItem = { type: "listItem"; content: TextParagraph[] };

export type TextBlockNode =
  | TextParagraph
  | TextHeading
  | { type: "bulletList"; content: TextListItem[] }
  | { type: "orderedList"; content: TextListItem[] }
  | { type: "blockquote"; content: Array<TextParagraph | TextHeading> }
  | { type: "horizontalRule" };

/** Subset of a Tiptap document. HTML is derived at render/export time, never stored. */
export type TextDocument = {
  type: "doc";
  content: TextBlockNode[];
};

export type RootProps = Record<string, never>;

export type SectionProps = {
  tag: "section" | "header" | "footer" | "main";
};

export type ContainerProps = {
  layout: "flex" | "grid";
  direction: "row" | "column";
  wrap: boolean;
  gap: string;
  align: "flex-start" | "center" | "flex-end" | "stretch";
  justify: "flex-start" | "center" | "flex-end" | "space-between" | "space-around";
  columns: number;
};

export type TextProps = { content: TextDocument };
export type ImageProps = { src: string; alt: string };
export type ButtonProps = { label: string; href: string };
export type SpacerProps = { size: string };
export type HtmlProps = { html: string };

export type NodePropsByType = {
  root: RootProps;
  section: SectionProps;
  container: ContainerProps;
  text: TextProps;
  image: ImageProps;
  button: ButtonProps;
  spacer: SpacerProps;
  html: HtmlProps;
};

export type Node = {
  [T in BlockType]: {
    id: string;
    type: T;
    props: NodePropsByType[T];
    styles: NodeStyles;
    children: Node[];
  };
}[BlockType];

export type PageMeta = {
  title: string;
  slug: string;
};

export type Page = {
  id: string;
  version: number;
  root: Node;
  meta: PageMeta;
};
