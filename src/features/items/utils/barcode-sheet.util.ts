import type { BarcodeEntry } from "../api/item-barcode.api";
import {
  DEFAULT_BARCODE_TEMPLATE,
  type BarcodeLabelTemplate,
} from "../store/barcode-templates.store";
import { encodeCode128 } from "./code128.util";

const COL_GAP = 8;
const NAME_LINE_H = 3.6;
const NAME_MAX_LINES = 3;
const ROW_GAP = 9;
const MAX_MODULE_W = 0.33;
const QUIET_ZONE_MODULES = 10;

function sheetFilename(barcodes: BarcodeEntry[]): string {
  if (barcodes.length === 1) {
    const slug = (barcodes[0].name || barcodes[0].value || "item")
      .replace(/[^a-zA-Z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
    return `barcode-${slug || barcodes[0].id}.pdf`;
  }
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `barcodes-${barcodes.length}-${stamp}.pdf`;
}

/** Builds the barcode label sheet in the browser and opens it as a PDF in a new tab (or downloads as fallback). */
export async function downloadBarcodeSheetPdf(
  barcodes: BarcodeEntry[],
  previewWindow?: Window | null,
  template: BarcodeLabelTemplate = DEFAULT_BARCODE_TEMPLATE,
): Promise<void> {
  if (barcodes.length === 0) return;
  const { jsPDF } = await import("jspdf");

  const isCustomLabel = template.pageSize === "custom_label";
  const pageW = isCustomLabel
    ? Math.max(25, template.labelWidthMm)
    : template.pageSize === "letter"
      ? 215.9
      : 210;
  const pageH = isCustomLabel
    ? Math.max(15, template.labelHeightMm)
    : template.pageSize === "letter"
      ? 279.4
      : 297;
  const marginX = isCustomLabel ? 3 : 14;
  const marginY = isCustomLabel ? 2.5 : 16;
  const cols = isCustomLabel ? 1 : Math.max(1, Math.min(6, Math.floor(template.cols || 3)));
  const barH = Math.max(6, Math.min(40, template.barHeightMm || 17));
  const maxColW = (pageW - marginX * 2 - (cols > 1 ? COL_GAP * (cols - 1) : 0)) / cols;
  const cellW = isCustomLabel
    ? pageW - marginX * 2
    : Math.min(maxColW, Math.max(20, template.labelWidthMm || maxColW));
  const nameBlockH = template.showName ? NAME_LINE_H * (isCustomLabel ? 1 : NAME_MAX_LINES) + 1.5 : 0;
  const valueBlockH = template.showValue ? 5 : 0;
  const rowH = isCustomLabel
    ? pageH - marginY * 2
    : Math.max(template.labelHeightMm || 33, nameBlockH + barH + valueBlockH) + ROW_GAP;

  const doc = new jsPDF({
    unit: "mm",
    format: isCustomLabel ? [pageW, pageH] : template.pageSize,
    orientation: isCustomLabel && pageW > pageH ? "landscape" : "portrait",
  });
  doc.setProperties({ title: `Barcodes (${barcodes.length}) — ${template.name}` });

  const rowsPerPage = isCustomLabel
    ? 1
    : Math.max(1, Math.floor((pageH - marginY * 2 + ROW_GAP) / rowH));
  const perPage = rowsPerPage * cols;
  const totalPages = Math.max(1, Math.ceil(barcodes.length / perPage));

  barcodes.forEach((entry, index) => {
    if (index > 0 && index % perPage === 0) doc.addPage();
    const slot = index % perPage;
    const x = marginX + (slot % cols) * (cellW + COL_GAP);
    let y = marginY + Math.floor(slot / cols) * rowH;

    const name = (entry.name || entry.value || "").trim();
    if (template.showName) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(isCustomLabel ? 7 : 8);
      doc.setTextColor(30, 41, 59);
      const maxLines = isCustomLabel ? 1 : NAME_MAX_LINES;
      const lines = (doc.splitTextToSize(name, cellW) as string[]).slice(0, maxLines);
      lines.forEach((line, i) => doc.text(line, x, y + NAME_LINE_H * (i + 1) - 0.8));
      y += NAME_LINE_H * Math.max(1, lines.length) + 1.2;
    }

    const { modules, totalModules, text } = encodeCode128(entry.value || name || String(entry.id));
    const moduleW = Math.min(MAX_MODULE_W, (cellW - 2) / (totalModules + QUIET_ZONE_MODULES));
    doc.setFillColor(0, 0, 0);
    let cursor = x;
    modules.forEach((width, i) => {
      const w = width * moduleW;
      if (i % 2 === 0) doc.rect(cursor, y, w, barH, "F");
      cursor += w;
    });
    y += barH + 3.2;

    if (template.showValue) {
      doc.setFont("courier", "normal");
      doc.setFontSize(isCustomLabel ? 6.5 : 7.5);
      doc.setTextColor(51, 65, 85);
      const valueLine = (doc.splitTextToSize(text, cellW) as string[])[0] ?? "";
      doc.text(valueLine, x, y);
    }
  });

  if (!isCustomLabel && totalPages > 1) {
    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      doc.setPage(pageNum);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Page ${pageNum} of ${totalPages}`, pageW - marginX, pageH - 7, { align: "right" });
    }
  }

  const blob = doc.output("blob");
  const blobUrl = URL.createObjectURL(blob);

  if (previewWindow && !previewWindow.closed) {
    previewWindow.location.replace(blobUrl);
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 300_000);
    return;
  }

  const opened = typeof window !== "undefined" ? window.open(blobUrl, "_blank") : null;
  if (opened) {
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 300_000);
  } else {
    URL.revokeObjectURL(blobUrl);
    doc.save(sheetFilename(barcodes));
  }
}
