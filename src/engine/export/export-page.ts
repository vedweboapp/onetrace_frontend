import type { Css, Node, Page, TextDocument, TextInline } from "../schema/types";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cssToString(css: Css): string {
  return Object.entries(css)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => {
      const kebab = k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
      return `${kebab}: ${String(v)};`;
    })
    .join(" ");
}

function renderInlineToHtml(inline: TextInline): string {
  if (inline.type === "hardBreak") return "<br />";
  let text = escapeHtml(inline.text);
  for (const mark of inline.marks ?? []) {
    switch (mark.type) {
      case "bold":
        text = `<strong>${text}</strong>`;
        break;
      case "italic":
        text = `<em>${text}</em>`;
        break;
      case "underline":
        text = `<u>${text}</u>`;
        break;
      case "strike":
        text = `<s>${text}</s>`;
        break;
      case "code":
        text = `<code>${text}</code>`;
        break;
      case "link":
        text = `<a href="${escapeHtml(mark.attrs.href)}">${text}</a>`;
        break;
    }
  }
  return text;
}

export function textDocumentToHtml(doc: TextDocument): string {
  return doc.content
    .map((block) => {
      if (block.type === "horizontalRule") return "<hr />";
      if (block.type === "heading") {
        const inner = (block.content ?? []).map(renderInlineToHtml).join("");
        return `<h${block.attrs.level}>${inner}</h${block.attrs.level}>`;
      }
      if (block.type === "paragraph") {
        const inner = (block.content ?? []).map(renderInlineToHtml).join("");
        return `<p>${inner}</p>`;
      }
      if (block.type === "blockquote") {
        const inner = (block.content ?? [])
          .map((p) => `<p>${(p.content ?? []).map(renderInlineToHtml).join("")}</p>`)
          .join("");
        return `<blockquote>${inner}</blockquote>`;
      }
      if (block.type === "bulletList" || block.type === "orderedList") {
        const tag = block.type === "bulletList" ? "ul" : "ol";
        const items = (block.content ?? [])
          .map(
            (li) =>
              `<li>${(li.content ?? [])
                .map((p) => `<p>${(p.content ?? []).map(renderInlineToHtml).join("")}</p>`)
                .join("")}</li>`,
          )
          .join("");
        return `<${tag}>${items}</${tag}>`;
      }
      return "";
    })
    .join("");
}

function collectCssRules(node: Node, desktopRules: string[], tabletRules: string[], mobileRules: string[]): void {
  const cls = `.node-${node.id}`;
  const d = cssToString(node.styles.desktop);
  if (d) desktopRules.push(`${cls} { ${d} }`);
  if (node.styles.tablet) {
    const t = cssToString(node.styles.tablet);
    if (t) tabletRules.push(`${cls} { ${t} }`);
  }
  if (node.styles.mobile) {
    const m = cssToString(node.styles.mobile);
    if (m) mobileRules.push(`${cls} { ${m} }`);
  }
  for (const child of node.children) {
    collectCssRules(child, desktopRules, tabletRules, mobileRules);
  }
}

function renderNodeToHtml(node: Node): string {
  const cls = `node-${node.id}`;
  const childrenHtml = node.children.map(renderNodeToHtml).join("");

  switch (node.type) {
    case "root":
      return `<div class="${cls}" data-node-id="${escapeHtml(node.id)}">${childrenHtml}</div>`;
    case "section": {
      const tag = node.props.tag;
      return `<${tag} class="${cls}" data-node-id="${escapeHtml(node.id)}">${childrenHtml}</${tag}>`;
    }
    case "container":
      return `<div class="${cls}" data-node-id="${escapeHtml(node.id)}">${childrenHtml}</div>`;
    case "text":
      return `<div class="${cls}" data-node-id="${escapeHtml(node.id)}">${textDocumentToHtml(node.props.content)}</div>`;
    case "image":
      return `<img class="${cls}" data-node-id="${escapeHtml(node.id)}" src="${escapeHtml(node.props.src)}" alt="${escapeHtml(node.props.alt)}" />`;
    case "button":
      return `<a class="${cls}" data-node-id="${escapeHtml(node.id)}" href="${escapeHtml(node.props.href)}">${escapeHtml(node.props.label)}</a>`;
    case "spacer":
      return `<div class="${cls}" data-node-id="${escapeHtml(node.id)}"></div>`;
    case "html":
      return `<div class="${cls}" data-node-id="${escapeHtml(node.id)}">${node.props.html}</div>`;
  }
}

export function exportPage(page: Page): { html: string; css: string } {
  const desktopRules: string[] = [];
  const tabletRules: string[] = [];
  const mobileRules: string[] = [];

  collectCssRules(page.root, desktopRules, tabletRules, mobileRules);

  const cssParts: string[] = [...desktopRules];
  if (tabletRules.length > 0) {
    cssParts.push(`@media (max-width: 768px) {\n  ${tabletRules.join("\n  ")}\n}`);
  }
  if (mobileRules.length > 0) {
    cssParts.push(`@media (max-width: 375px) {\n  ${mobileRules.join("\n  ")}\n}`);
  }

  return {
    html: renderNodeToHtml(page.root),
    css: cssParts.join("\n"),
  };
}
