import { resolveBackendOrigin } from "@/core/config/api-url.util";
import { getEntityAttachmentName } from "@/shared/attachments/download-entity-attachment.util";
import type {
  EmailTemplate,
  EmailTemplateAttachment,
  EmailTemplateUserRef,
} from "@/features/email-templates/types/email-template.types";

export type EmailAttachmentView = { key: string; name: string; size: number };

const ALLOWED_TAGS = new Set([
  "p", "br", "div", "span", "strong", "b", "em", "i", "u", "s", "strike", "mark", "a", "img",
  "ul", "ol", "li", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "code", "pre", "hr",
  "table", "colgroup", "col", "thead", "tbody", "tfoot", "tr", "th", "td",
]);
const DROP_TAGS = new Set(["script", "style", "iframe", "object", "embed", "template", "noscript", "svg", "math", "form"]);
const ALLOWED_ATTRS = new Set([
  "style", "href", "target", "rel", "src", "alt", "title", "width", "height", "colspan", "rowspan",
  "colwidth", "data-color", "data-align", "data-indent", "data-email-button", "data-label", "data-bg",
]);

export function isSafeEmailUrl(raw: string, image = false): boolean {
  const url = raw.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(url)) return true;
  if (/^\{\{[\w.\-]+\}\}$/.test(url)) return true;
  return image && /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(url);
}

function cleanStyle(style: string): string {
  return style
    .split(";")
    .map((d) => d.trim())
    .filter((d) => d && !/url\s*\(|expression|javascript:|@import|position\s*:\s*(fixed|absolute)/i.test(d))
    .join("; ");
}

function cleanNode(parent: Element) {
  for (const child of Array.from(parent.children)) {
    const tag = child.tagName.toLowerCase();
    if (DROP_TAGS.has(tag)) {
      child.remove();
      continue;
    }
    cleanNode(child);
    if (!ALLOWED_TAGS.has(tag)) {
      child.replaceWith(...Array.from(child.childNodes));
      continue;
    }
    for (const attr of Array.from(child.attributes)) {
      const name = attr.name.toLowerCase();
      if (!ALLOWED_ATTRS.has(name)) {
        child.removeAttribute(attr.name);
      } else if (name === "style") {
        const style = cleanStyle(attr.value);
        if (style) child.setAttribute("style", style);
        else child.removeAttribute("style");
      } else if ((name === "href" || name === "src") && !isSafeEmailUrl(attr.value, name === "src")) {
        child.removeAttribute(attr.name);
      }
    }
    if (tag === "a") {
      child.setAttribute("rel", "noopener noreferrer");
    }
  }
}

export function sanitizeEmailHtml(html: string): string {
  if (!html || typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export function isEmailBodyEmpty(html: string): boolean {
  if (/<(img|hr|table)\b|data-email-button/i.test(html)) return false;
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim() === "";
}

/** Shared typography for the editor canvas and the preview iframe. */
export function emailContentCss(scope: string): string {
  return `
${scope} { font-family: Arial, Helvetica, sans-serif; font-size: 14px; line-height: 1.6; color: #1e293b; overflow-wrap: anywhere; }
${scope} p { margin: 0 0 8px; }
${scope} h1 { font-size: 26px; font-weight: 700; margin: 0 0 10px; }
${scope} h2 { font-size: 21px; font-weight: 700; margin: 0 0 10px; }
${scope} h3 { font-size: 17px; font-weight: 700; margin: 0 0 8px; }
${scope} ul { list-style: disc; padding-left: 24px; margin: 0 0 8px; }
${scope} ol { list-style: decimal; padding-left: 24px; margin: 0 0 8px; }
${scope} li p { margin: 0; }
${scope} a { color: #2563eb; text-decoration: underline; }
${scope} blockquote { border-left: 3px solid #cbd5e1; margin: 0 0 8px; padding-left: 12px; color: #475569; }
${scope} code { background: #f1f5f9; border-radius: 4px; padding: 1px 4px; font-family: monospace; }
${scope} pre { background: #0f172a; color: #f8fafc; border-radius: 6px; padding: 10px 12px; overflow-x: auto; }
${scope} pre code { background: none; padding: 0; }
${scope} hr { border: 0; border-top: 1px solid #e2e8f0; margin: 14px 0; }
${scope} img { display: block; max-width: 100%; height: auto; margin-top: 8px; margin-bottom: 8px; }
${scope} table { border-collapse: collapse; width: 100%; margin: 0 0 10px; table-layout: fixed; }
${scope} th, ${scope} td { border: 1px solid #e2e8f0; padding: 6px 8px; vertical-align: top; }
${scope} th { background: #f8fafc; font-weight: 600; text-align: left; }
${scope} td p, ${scope} th p { margin: 0; }
${scope} [data-email-button] { margin: 10px 0; }
${scope} [data-email-button] a { display: inline-block; padding: 10px 20px; border-radius: 6px; color: #ffffff; font-weight: 600; text-decoration: none; }
`;
}

export function emailUserName(user: EmailTemplateUserRef | null | undefined): string {
  return user?.username?.trim() || user?.email?.trim() || "";
}

export function emailModuleLabel(template: EmailTemplate, modules: Array<{ value: string; label: string }>): string {
  return (
    template.module_label?.trim() ||
    modules.find((m) => m.value === template.module_name)?.label ||
    template.module_name
  );
}

export function resolveEmailMediaUrl(raw: string | null | undefined): string {
  const url = raw?.trim() ?? "";
  if (!url || /^(https?:|data:|blob:)/i.test(url)) return url;
  return `${resolveBackendOrigin().replace(/\/$/, "")}${url.startsWith("/") ? url : `/${url}`}`;
}

export function emailAttachmentView(a: EmailTemplateAttachment): EmailAttachmentView {
  return {
    key: `saved-${a.id}`,
    name: getEntityAttachmentName(a),
    size: Number(a.file_size) || 0,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
