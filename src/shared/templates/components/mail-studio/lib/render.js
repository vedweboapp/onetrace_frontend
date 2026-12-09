import sanitize from "sanitize-html";
import { fonts, layouts } from "./model.js";
export const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const bound = (v, a, b) => Math.min(b, Math.max(a, Number(v) || 0));
const color = (v, f) => (/^#[0-9a-f]{6}$/i.test(v) ? v : f);
const url = (v, img = false) =>
  /^(https?:\/\/|mailto:|tel:)/i.test(v) ||
  /^\$\{[^{}]+\}$/.test(v) ||
  (img && /^data:image\/(png|jpeg|gif|webp);base64,[\w+/=]+$/i.test(v))
    ? esc(v)
    : "";
const cleanConfig = {
  allowedTags:
    "p br div span b strong i em u s strike a ul ol li font img table tbody thead tfoot tr td th hr h1 h2 h3 h4 center blockquote sup sub".split(
      " ",
    ),
  allowedAttributes: {
    "*": [
      "style",
      "align",
      "width",
      "height",
      "valign",
      "bgcolor",
      "color",
      "face",
      "size",
      "colspan",
      "rowspan",
      "cellpadding",
      "cellspacing",
      "border",
    ],
    a: ["href", "title"],
    img: ["src", "alt", "width", "height", "style"],
  },
  allowedSchemes: ["https", "http", "mailto", "tel"],
  allowedSchemesByTag: { img: ["http", "https", "data"] },
  allowProtocolRelative: false,
  allowedStyles: {
    "*": Object.fromEntries(
      "color background-color font-size font-family font-weight font-style text-decoration text-align line-height padding padding-left padding-right padding-top padding-bottom margin border border-radius width max-width height vertical-align display letter-spacing"
        .split(" ")
        .map((k) => [k, [/^[#\w\s.,%()'"-]+$/]]),
    ),
  },
};
export const clean = (s) => sanitize(String(s ?? ""), cleanConfig);
function value(key, record) {
  const dot = key.indexOf(".");
  return record?.[key.slice(0, dot)]?.[key.slice(dot + 1)];
}
export function merge(source, record, escape = false) {
  return String(source ?? "").replace(/\$\{([^}]+)\}/g, (orig, k) => {
    const v = value(k, record);
    return v == null ? orig : escape ? esc(v) : String(v);
  });
}
export function rowHTML(b, d, preview = false) {
  const text = (s) => clean(preview ? merge(s, d.record, true) : s),
    plain = (s) => esc(preview ? merge(s, d.record) : s);
  const link = (s) => (preview ? merge(s, d.record) : s);
  const picture = (c) => {
    const src = url(link(c.src), true);
    const image = src
      ? '<img alt="' +
        plain(c.alt) +
        '" src="' +
        src +
        '" width="' +
        Math.round((d.width * bound(c.width, 1, 100)) / 100) +
        '" style="display:inline-block;max-width:100%;height:auto;width:' +
        bound(c.width, 1, 100) +
        '%">'
      : '<span style="color:#707d73">' + plain(c.alt || "Image") + "</span>";
    return c.href
      ? '<a href="' + url(link(c.href)) + '">' + image + "</a>"
      : image;
  };
  const align = ["left", "right", "center", "justify"].includes(b.align)
    ? b.align
    : "left";
  let body = "";
  switch (b.type) {
    case "Image":
      body = picture(b);
      break;
    case "Button":
      body =
        '<a href="' +
        url(link(b.href)) +
        '" style="display:inline-block;background:' +
        color(b.button, "#274b3f") +
        ";color:" +
        color(b.ink, "#ffffff") +
        ";padding:12px 20px;border-radius:" +
        bound(b.radius, 0, 50) +
        'px;text-decoration:none;font-weight:bold">' +
        plain(b.label) +
        "</a>";
      break;
    case "Spacer":
      body =
        '<div style="height:' +
        bound(b.height, 1, 300) +
        "px;line-height:" +
        bound(b.height, 1, 300) +
        'px">&nbsp;</div>';
      break;
    case "Divider":
      body =
        '<div style="border-top:' +
        bound(b.line, 1, 10) +
        "px solid " +
        color(b.border, "#cccccc") +
        '"></div>';
      break;
    case "Columns": {
      const widths = layouts[b.layout] || layouts["Two equal"];
      body =
        '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>' +
        b.cells
          .slice(0, widths.length)
          .map(
            (c, i) =>
              '<td class="stack" width="' +
              widths[i] +
              '%" valign="top" style="padding:5px">' +
              (c.type === "Image" ? picture(c) : text(c.html)) +
              "</td>",
          )
          .join("") +
        "</tr></table>";
      break;
    }
    case "Table":
    case "Subform": {
      const dynamic = b.type === "Subform";
      const records = Array.isArray(d.record[b.subform])
        ? d.record[b.subform]
        : [];
      const rows = dynamic
        ? [
            b.keys,
            ...(preview
              ? records.map((r) => b.keys.map((k) => r[k] ?? ""))
              : [b.keys.map((k) => "${" + b.subform + "." + k + "}")]),
          ]
        : b.grid;
      body =
        '<table align="' +
        align +
        '" width="' +
        bound(b.width, 1, 100) +
        '%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' +
        rows
          .map(
            (r, i) =>
              "<tr>" +
              r
                .map((s, j) => {
                  const tag = i === 0 && b.head ? "th" : "td";
                  return (
                    "<" +
                    tag +
                    ' style="text-align:left;padding:8px;border:' +
                    bound(b.line, 0, 6) +
                    "px solid " +
                    color(b.border, "#dddddd") +
                    ";background:" +
                    color(
                      i === 0 && b.head ? b.headColor : b.rowColor,
                      "#ffffff",
                    ) +
                    ";" +
                    (b.colWidths[j]
                      ? "width:" + bound(b.colWidths[j], 1, 100) + "%"
                      : "") +
                    '">' +
                    (dynamic ? esc(s) : plain(s)) +
                    "</" +
                    tag +
                    ">"
                  );
                })
                .join("") +
              "</tr>",
          )
          .join("") +
        "</table>";
      break;
    }
    default:
      body = text(b.html);
  }
  const font = fonts.includes(b.font)
    ? b.font
    : fonts.includes(d.font)
      ? d.font
      : "Arial";
  return (
    '<div style="overflow-wrap:anywhere;background-color:' +
    color(b.bg, "transparent") +
    ";color:" +
    color(b.color, "#242e28") +
    ";font-family:" +
    font +
    ";font-size:" +
    bound(b.size, 8, 96) +
    "px;line-height:" +
    (b.type === "Heading" ? "1.04" : "1.45") +
    ";text-align:" +
    align +
    ";padding:" +
    bound(b.pad, 0, 100) +
    "px " +
    bound(b.inset, 0, 100) +
    'px">' +
    body +
    "</div>"
  );
}
export function emailHTML(d, preview = false) {
  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
    esc(preview ? merge(d.subject, d.record) : d.subject) +
    '</title><style>@media(max-width:520px){.stack{display:block!important;width:auto!important}}</style></head><body style="margin:0;background:' +
    color(d.outer, "#eeeeee") +
    '"><div style="display:none;max-height:0;overflow:hidden">' +
    esc(preview ? merge(d.preheader, d.record) : d.preheader) +
    '</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="' +
    bound(d.width, 320, 900) +
    '" style="max-width:100%;width:100%;max-width:' +
    bound(d.width, 320, 900) +
    "px;background:" +
    color(d.inner, "#ffffff") +
    '" cellspacing="0" cellpadding="0">' +
    d.blocks
      .map((b) => "<tr><td>" + rowHTML(b, d, preview) + "</td></tr>")
      .join("") +
    "</table></td></tr></table></body></html>"
  );
}
