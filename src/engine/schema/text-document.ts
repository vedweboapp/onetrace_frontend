import { SchemaError } from "./errors";
import { isRecord } from "./guards";
import type { TextBlockNode, TextDocument, TextHeading, TextInline, TextListItem, TextMark, TextParagraph } from "./types";
import { isSafeUrl } from "./urls";

const MAX_TEXT = 50_000;
const MAX_BLOCKS = 500;

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new SchemaError("invalid", `${label} must be an object`);
  return value;
}

function parseMarks(value: unknown): TextMark[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new SchemaError("invalid", "Text marks must be an array");
  return value.map((mark) => {
    const record = requireRecord(mark, "Text mark");
    switch (record.type) {
      case "bold":
      case "italic":
      case "underline":
      case "strike":
      case "code":
        if (Object.keys(record).length !== 1) {
          throw new SchemaError("invalid", `Mark "${record.type}" does not take attributes`);
        }
        return { type: record.type };
      case "link": {
        const attrs = requireRecord(record.attrs, "Link mark");
        if (typeof attrs.href !== "string" || !isSafeUrl(attrs.href)) {
          throw new SchemaError("invalid", "Link mark href must be an http(s), mailto, hash, or site-relative URL");
        }
        if (Object.keys(attrs).some((key) => key !== "href") || Object.keys(record).some((key) => key !== "type" && key !== "attrs")) {
          throw new SchemaError("invalid", "Link mark only allows attrs.href");
        }
        return { type: "link", attrs: { href: attrs.href } };
      }
      default:
        throw new SchemaError("invalid", "Unsupported text mark");
    }
  });
}

function parseInline(value: unknown): TextInline {
  const record = requireRecord(value, "Inline node");
  if (record.type === "hardBreak") {
    if (Object.keys(record).length !== 1) throw new SchemaError("invalid", "hardBreak takes no fields");
    return { type: "hardBreak" };
  }
  if (record.type !== "text" || typeof record.text !== "string") {
    throw new SchemaError("invalid", "Inline node must be text or hardBreak");
  }
  if (record.text.length > MAX_TEXT) throw new SchemaError("invalid", "Text node is too long");
  const extra = Object.keys(record).filter((key) => key !== "type" && key !== "text" && key !== "marks");
  if (extra.length > 0) throw new SchemaError("invalid", "Text node has unknown fields");
  const marks = parseMarks(record.marks);
  return marks ? { type: "text", text: record.text, marks } : { type: "text", text: record.text };
}

function parseInlines(value: unknown): TextInline[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new SchemaError("invalid", "Inline content must be an array");
  return value.map(parseInline);
}

function parseParagraph(record: Record<string, unknown>): TextParagraph {
  const extra = Object.keys(record).filter((key) => key !== "type" && key !== "content");
  if (extra.length > 0) throw new SchemaError("invalid", "Paragraph has unknown fields");
  const content = parseInlines(record.content);
  return content ? { type: "paragraph", content } : { type: "paragraph" };
}

function parseHeading(record: Record<string, unknown>): TextHeading {
  const attrs = requireRecord(record.attrs, "Heading");
  const level = attrs.level;
  if (level !== 1 && level !== 2 && level !== 3) {
    throw new SchemaError("invalid", "Heading level must be 1, 2, or 3");
  }
  if (Object.keys(attrs).some((key) => key !== "level")) {
    throw new SchemaError("invalid", "Heading attrs only allow level");
  }
  const extra = Object.keys(record).filter((key) => key !== "type" && key !== "attrs" && key !== "content");
  if (extra.length > 0) throw new SchemaError("invalid", "Heading has unknown fields");
  const content = parseInlines(record.content);
  return content
    ? { type: "heading", attrs: { level }, content }
    : { type: "heading", attrs: { level } };
}

function parseListItem(value: unknown): TextListItem {
  const record = requireRecord(value, "List item");
  if (record.type !== "listItem" || !Array.isArray(record.content)) {
    throw new SchemaError("invalid", "List item must contain paragraphs");
  }
  if (Object.keys(record).some((key) => key !== "type" && key !== "content")) {
    throw new SchemaError("invalid", "List item has unknown fields");
  }
  const content = record.content.map((child) => {
    const paragraph = requireRecord(child, "List item paragraph");
    if (paragraph.type !== "paragraph") throw new SchemaError("invalid", "List items contain paragraphs only");
    return parseParagraph(paragraph);
  });
  return { type: "listItem", content };
}

function parseBlock(value: unknown): TextBlockNode {
  const record = requireRecord(value, "Text block");
  switch (record.type) {
    case "paragraph":
      return parseParagraph(record);
    case "heading":
      return parseHeading(record);
    case "bulletList":
    case "orderedList": {
      if (!Array.isArray(record.content)) throw new SchemaError("invalid", "List content must be an array");
      if (Object.keys(record).some((key) => key !== "type" && key !== "content")) {
        throw new SchemaError("invalid", "List has unknown fields");
      }
      return { type: record.type, content: record.content.map(parseListItem) };
    }
    case "blockquote": {
      if (!Array.isArray(record.content)) throw new SchemaError("invalid", "Blockquote content must be an array");
      if (Object.keys(record).some((key) => key !== "type" && key !== "content")) {
        throw new SchemaError("invalid", "Blockquote has unknown fields");
      }
      const content = record.content.map((child) => {
        const block = requireRecord(child, "Blockquote child");
        if (block.type === "paragraph") return parseParagraph(block);
        if (block.type === "heading") return parseHeading(block);
        throw new SchemaError("invalid", "Blockquote contains paragraphs and headings only");
      });
      return { type: "blockquote", content };
    }
    case "horizontalRule":
      if (Object.keys(record).length !== 1) throw new SchemaError("invalid", "horizontalRule takes no fields");
      return { type: "horizontalRule" };
    default:
      throw new SchemaError("invalid", "Unsupported text block");
  }
}

export function parseTextDocument(input: unknown): TextDocument {
  const record = requireRecord(input, "Text document");
  if (record.type !== "doc" || !Array.isArray(record.content)) {
    throw new SchemaError("invalid", "Text content must be a Tiptap doc");
  }
  if (Object.keys(record).some((key) => key !== "type" && key !== "content")) {
    throw new SchemaError("invalid", "Text document has unknown fields");
  }
  if (record.content.length > MAX_BLOCKS) throw new SchemaError("invalid", "Text document is too large");
  return { type: "doc", content: record.content.map(parseBlock) };
}

export function textDocument(content: TextBlockNode[]): TextDocument {
  return parseTextDocument({ type: "doc", content });
}

export function textRun(text: string, marks?: TextMark[]): TextInline {
  return marks && marks.length > 0 ? { type: "text", text, marks } : { type: "text", text };
}

export function paragraph(...runs: Array<string | TextInline>): TextParagraph {
  return {
    type: "paragraph",
    content: runs.map((run) => (typeof run === "string" ? textRun(run) : run)),
  };
}

export function heading(level: 1 | 2 | 3, text: string): TextHeading {
  return { type: "heading", attrs: { level }, content: [textRun(text)] };
}
