import type { BarcodeEntry } from "../api/item-barcode.api";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Check whether a base64 SVG data URI already embeds a `<text>` label. */
function svgAlreadyHasText(dataUri: string): boolean {
  const prefix = "data:image/svg+xml;base64,";
  if (!dataUri.startsWith(prefix)) return false;
  try {
    const decoded = atob(dataUri.slice(prefix.length));
    return /<text[\s>]/i.test(decoded);
  } catch {
    return false;
  }
}

export function buildBarcodeSheetHtml(barcodes: BarcodeEntry[]): string {
  const cards = barcodes
    .map((entry) => {
      const name = escapeHtml(entry.name || entry.value || "");
      const value = escapeHtml(entry.value || "");
      const src = escapeHtml(entry.barcode);
      const showValue = value && !svgAlreadyHasText(entry.barcode);
      return `<div class="card">
        <div class="name">${name}</div>
        <img class="barcode-img" src="${src}" alt="${value || name}" />
        ${showValue ? `<div class="value">${value}</div>` : ""}
      </div>`;
    })
    .join("\n");

  const countLabel = `${barcodes.length} barcode${barcodes.length === 1 ? "" : "s"}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Barcodes (${barcodes.length})</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 20px;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
    }
    .toolbar-title {
      font-size: 13px;
      font-weight: 600;
      color: #334155;
    }
    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .btn {
      appearance: none;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 12px;
      font-weight: 600;
      padding: 6px 14px;
      border-radius: 6px;
      cursor: pointer;
    }
    .btn-primary {
      background: #0284c7;
      border-color: #0284c7;
      color: #ffffff;
    }
    .btn-primary:hover { background: #0369a1; }
    .sheet {
      max-width: 210mm;
      min-height: 297mm;
      margin: 20px auto;
      padding: 14mm;
      background: #ffffff;
      box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 24px 28px;
      align-items: start;
    }
    .card {
      break-inside: avoid;
      page-break-inside: avoid;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }
    .name {
      font-size: 11px;
      line-height: 1.3;
      color: #1e293b;
      margin-bottom: 4px;
      word-break: break-word;
    }
    .barcode-img {
      display: block;
      width: 100%;
      max-width: 190px;
      height: auto;
    }
    .value {
      margin-top: 3px;
      font-size: 10px;
      line-height: 1.2;
      color: #334155;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    @media print {
      body { background: #ffffff; }
      .toolbar { display: none !important; }
      .sheet {
        max-width: none;
        min-height: 0;
        margin: 0;
        padding: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span class="toolbar-title">${countLabel}</span>
    <div class="toolbar-actions">
      <button type="button" class="btn btn-primary" onclick="window.print()">Print / Save PDF</button>
    </div>
  </div>
  <main class="sheet">
    <div class="grid">
      ${cards}
    </div>
  </main>
  <script>
    window.addEventListener("load", function () {
      setTimeout(function () { window.print(); }, 200);
    });
  </script>
</body>
</html>`;
}

/**
 * Opens a printable 3-column barcode sheet in a new tab and triggers the print dialog.
 * Returns `false` if the browser blocked the popup.
 */
export function openBarcodePrintSheet(barcodes: BarcodeEntry[]): boolean {
  if (typeof window === "undefined" || barcodes.length === 0) return false;
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.open();
  win.document.write(buildBarcodeSheetHtml(barcodes));
  win.document.close();
  return true;
}
