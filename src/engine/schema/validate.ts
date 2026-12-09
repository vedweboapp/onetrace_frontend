import { allowedChildTypes, canHaveChild } from "./constraints";
import { SchemaError } from "./errors";
import { assertExactKeys, isRecord } from "./guards";
import { parseTextDocument } from "./text-document";
import type { BlockType, Css, Node, NodeStyles, Page } from "./types";
import { isBlockType, PAGE_SCHEMA_VERSION } from "./types";
import { isSafeImageSrc, isSafeUrl } from "./urls";

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LENGTH_PATTERN = /^(0|(\d+(\.\d+)?)(px|rem|em|%|vh|vw))$/;
const SAFE_CSS = /^[a-zA-Z0-9#.,%()\-\s'"/]+$/;

const CSS_ENUMS = {
  display: ["block", "flex", "grid", "inline-block", "inline-flex", "none"],
  flexDirection: ["row", "column", "row-reverse", "column-reverse"],
  flexWrap: ["nowrap", "wrap"],
  textAlign: ["left", "center", "right", "justify"],
  objectFit: ["cover", "contain", "fill", "none", "scale-down"],
} as const;

const CSS_STRING_KEYS = [
  "flex",
  "gap",
  "alignItems",
  "justifyContent",
  "gridTemplateColumns",
  "padding",
  "margin",
  "width",
  "maxWidth",
  "minWidth",
  "height",
  "minHeight",
  "backgroundColor",
  "color",
  "fontFamily",
  "fontSize",
  "lineHeight",
  "borderRadius",
  "border",
] as const;

function fail(message: string): never {
  throw new SchemaError("invalid", message);
}

function requireString(value: unknown, label: string, max = 500): string {
  if (typeof value !== "string") fail(`${label} must be a string`);
  if (value.length > max) fail(`${label} is too long`);
  return value;
}

function requireId(value: unknown): string {
  const id = requireString(value, "Node id", 80);
  if (!ID_PATTERN.test(id)) fail("Node id contains unsupported characters");
  return id;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], label: string): T {
  if (typeof value !== "string" || !(options as readonly string[]).includes(value)) {
    fail(`${label} must be one of ${options.join(", ")}`);
  }
  return value as T;
}

function requireLength(value: unknown, label: string): string {
  const length = requireString(value, label, 32);
  if (!LENGTH_PATTERN.test(length)) fail(`${label} must be a px, rem, em, %, vh, or vw length`);
  return length;
}

function assertSafeCss(value: string, label: string): void {
  if (value.length === 0 || value.length > 120) fail(`${label} must be a short CSS value`);
  if (/url\s*\(|expression\s*\(|javascript:/i.test(value) || !SAFE_CSS.test(value)) {
    fail(`${label} contains unsupported CSS`);
  }
}

function validateCss(input: unknown, label: string): Css {
  if (!isRecord(input)) fail(`${label} must be an object`);
  const css: Css = {};
  for (const [key, raw] of Object.entries(input)) {
    if (key === "fontWeight") {
      if (typeof raw === "number" && Number.isFinite(raw) && raw >= 1 && raw <= 1000) {
        css.fontWeight = raw;
        continue;
      }
      if (typeof raw === "string" && /^(normal|bold|bolder|lighter|[1-9]00)$/.test(raw)) {
        css.fontWeight = raw;
        continue;
      }
      fail("fontWeight is invalid");
    }
    if (key in CSS_ENUMS) {
      const options = CSS_ENUMS[key as keyof typeof CSS_ENUMS];
      const picked = oneOf(raw, options, key);
      Object.assign(css, { [key]: picked });
      continue;
    }
    if ((CSS_STRING_KEYS as readonly string[]).includes(key)) {
      if (typeof raw !== "string") fail(`${key} must be a string`);
      assertSafeCss(raw, key);
      Object.assign(css, { [key]: raw });
      continue;
    }
    fail(`Unknown style "${key}"`);
  }
  return css;
}

function validateStyles(input: unknown): NodeStyles {
  if (!isRecord(input)) fail("styles must be an object");
  assertExactKeys(input, ["desktop", "tablet", "mobile"], "styles");
  const styles: NodeStyles = { desktop: validateCss(input.desktop, "styles.desktop") };
  if (input.tablet !== undefined) styles.tablet = validateCss(input.tablet, "styles.tablet");
  if (input.mobile !== undefined) styles.mobile = validateCss(input.mobile, "styles.mobile");
  return styles;
}

function validateProps(type: BlockType, input: unknown): Node["props"] {
  if (!isRecord(input)) fail("props must be an object");
  switch (type) {
    case "root":
      assertExactKeys(input, [], "root props");
      return {};
    case "section":
      assertExactKeys(input, ["tag"], "section props");
      return { tag: oneOf(input.tag, ["section", "header", "footer", "main"] as const, "tag") };
    case "container": {
      assertExactKeys(input, ["layout", "direction", "wrap", "gap", "align", "justify", "columns"], "container props");
      if (typeof input.columns !== "number" || !Number.isInteger(input.columns) || input.columns < 1 || input.columns > 12) {
        fail("columns must be an integer from 1 to 12");
      }
      if (typeof input.wrap !== "boolean") fail("wrap must be a boolean");
      return {
        layout: oneOf(input.layout, ["flex", "grid"] as const, "layout"),
        direction: oneOf(input.direction, ["row", "column"] as const, "direction"),
        wrap: input.wrap,
        gap: requireLength(input.gap, "gap"),
        align: oneOf(input.align, ["flex-start", "center", "flex-end", "stretch"] as const, "align"),
        justify: oneOf(
          input.justify,
          ["flex-start", "center", "flex-end", "space-between", "space-around"] as const,
          "justify",
        ),
        columns: input.columns,
      };
    }
    case "text":
      assertExactKeys(input, ["content"], "text props");
      return { content: parseTextDocument(input.content) };
    case "image": {
      assertExactKeys(input, ["src", "alt"], "image props");
      const src = requireString(input.src, "src", 200_000);
      if (!isSafeImageSrc(src)) fail("Image src must be empty, site-relative, data:image, or http(s)");
      return { src, alt: requireString(input.alt, "alt", 500) };
    }
    case "button": {
      assertExactKeys(input, ["label", "href"], "button props");
      const href = requireString(input.href, "href", 2000);
      if (href !== "" && !isSafeUrl(href)) fail("Button href must be empty or a safe URL");
      return { label: requireString(input.label, "label", 500), href };
    }
    case "spacer":
      assertExactKeys(input, ["size"], "spacer props");
      return { size: requireLength(input.size, "size") };
    case "html":
      assertExactKeys(input, ["html"], "html props");
      return { html: requireString(input.html, "html", 100_000) };
  }
}

export function validateNode(input: unknown, parentType: BlockType | null): Node {
  if (!isRecord(input)) fail("Node must be an object");
  if (!isBlockType(input.type)) fail("Unknown block type");
  const type = input.type;
  if (parentType === null && type !== "root") fail("Page root must be type root");
  if (parentType !== null && type === "root") {
    throw new SchemaError("constraint", "root cannot be nested");
  }
  if (parentType !== null && !canHaveChild(parentType, type)) {
    throw new SchemaError("constraint", `${parentType} cannot contain ${type}`);
  }
  assertExactKeys(input, ["id", "type", "props", "styles", "children"], "node");
  const id = requireId(input.id);
  const props = validateProps(type, input.props);
  const styles = validateStyles(input.styles);
  if (!Array.isArray(input.children)) fail("children must be an array");
  if (input.children.length > 0 && allowedChildTypes(type).length === 0) {
    throw new SchemaError("constraint", `${type} cannot have children`);
  }
  const children = input.children.map((child) => validateNode(child, type));
  return { id, type, props, styles, children } as Node;
}

function assertUniqueIds(node: Node, seen: Set<string>): void {
  if (seen.has(node.id)) fail(`Duplicate node id "${node.id}"`);
  seen.add(node.id);
  node.children.forEach((child) => assertUniqueIds(child, seen));
}

export function validatePage(input: unknown): Page {
  if (!isRecord(input)) fail("Page must be an object");
  assertExactKeys(input, ["id", "version", "root", "meta"], "page");
  if (input.version !== PAGE_SCHEMA_VERSION) {
    throw new SchemaError("version", `Page version must be ${PAGE_SCHEMA_VERSION} before validation`);
  }
  if (!isRecord(input.meta)) fail("meta must be an object");
  assertExactKeys(input.meta, ["title", "slug"], "meta");
  const title = requireString(input.meta.title, "title", 200);
  const slug = requireString(input.meta.slug, "slug", 80);
  if (!SLUG_PATTERN.test(slug)) fail("slug must be lowercase letters, numbers, and hyphens");
  const root = validateNode(input.root, null);
  assertUniqueIds(root, new Set());
  return { id: requireId(input.id), version: PAGE_SCHEMA_VERSION, root, meta: { title, slug } };
}
