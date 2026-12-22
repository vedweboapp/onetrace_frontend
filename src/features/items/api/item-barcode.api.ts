import api from "@/core/api/axios";
import { ITEM_PATHS } from "./item.paths";

export type BarcodeEntry = {
  id: number;
  name: string;
  value: string;
  barcode_field?: string;
  barcode_format?: string;
  barcode: string;
};

export type GenerateBarcodesResult =
  | { kind: "barcodes"; barcodes: BarcodeEntry[]; total: number }
  | { kind: "pdf"; blob: Blob; filename: string }
  | { kind: "url"; url: string; filename: string }
  | { kind: "task"; taskId: string; total: number; status: string };

export type BarcodeTaskStatusResult = {
  state: "running" | "completed" | "failed";
  rawStatus: string;
  processed: number | null;
  total: number | null;
  percent: number | null;
  barcodes?: BarcodeEntry[];
  blob?: Blob;
  downloadUrl?: string;
  filename: string;
  error?: string;
};

function filenameFromDisposition(header: unknown, fallback = "barcodes.pdf"): string {
  if (typeof header !== "string") return fallback;
  const utf8 = header.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8?.[1]) return decodeURIComponent(utf8[1].replace(/["']/g, "").trim());
  const plain = header.match(/filename=([^;\n]+)/i);
  if (plain?.[1]) return plain[1].replace(/["']/g, "").trim() || fallback;
  return fallback;
}

function isPdfContentType(header: unknown): boolean {
  if (typeof header !== "string") return false;
  const lower = header.toLowerCase();
  return lower.includes("application/pdf") || lower.includes("application/octet-stream");
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function pickNumber(raw: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const val = raw[key];
    if (val === null || val === undefined || val === "") continue;
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function pickString(raw: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const val = raw[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

function parseBarcodesArray(raw: unknown): BarcodeEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: BarcodeEntry[] = [];
  for (const item of raw) {
    const rec = asRecord(item);
    const barcode = pickString(rec, ["barcode", "svg", "image"]);
    if (!barcode) continue;
    const id = pickNumber(rec, ["id", "item_id"]) ?? out.length + 1;
    const name = pickString(rec, ["name", "item_name"]) ?? "";
    const value = pickString(rec, ["value", "code", "sku"]) ?? name;
    out.push({
      id,
      name,
      value,
      barcode_field: pickString(rec, ["barcode_field"]) ?? undefined,
      barcode_format: pickString(rec, ["barcode_format"]) ?? undefined,
      barcode,
    });
  }
  return out;
}

async function parseBlobJson(blob: Blob): Promise<Record<string, unknown>> {
  const text = await blob.text();
  if (!text.trim()) return {};
  try {
    return asRecord(JSON.parse(text));
  } catch {
    return {};
  }
}

export function triggerBarcodePdfDownload(source: Blob | string, filename = "barcodes.pdf") {
  if (typeof window === "undefined") return;
  const href = typeof source === "string" ? source : URL.createObjectURL(source);
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  if (typeof source === "string") {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof source !== "string") {
    window.setTimeout(() => URL.revokeObjectURL(href), 60_000);
  }
}

/**
 * `POST item/generate-barcodes/` with `{ item_ids }`.
 * Handles either an immediate PDF response or an async `{ task_id }` response for polling.
 */
export async function generateItemBarcodes(itemIds: number[]): Promise<GenerateBarcodesResult> {
  const res = await api.post<Blob>(
    ITEM_PATHS.generateBarcodes,
    { item_ids: itemIds },
    { responseType: "blob", skipErrorToast: true },
  );
  const contentType = res.headers?.["content-type"];
  const filename = filenameFromDisposition(res.headers?.["content-disposition"], "barcodes.pdf");

  if (isPdfContentType(contentType)) {
    return { kind: "pdf", blob: res.data, filename };
  }

  const json = await parseBlobJson(res.data);
  if (json.success === false) {
    const msg = pickString(json, ["message", "error", "detail"]) ?? "Failed to generate barcodes.";
    throw new Error(msg);
  }

  const payload = asRecord(json.data ?? json);
  const barcodes = parseBarcodesArray(payload.barcodes);
  if (barcodes.length > 0) {
    const total = pickNumber(payload, ["total_items", "total", "count"]) ?? barcodes.length;
    return { kind: "barcodes", barcodes, total };
  }

  const taskId = pickString(payload, ["task_id", "taskId", "job_id", "id"]);
  if (taskId) {
    const total = pickNumber(payload, ["total", "total_items", "count"]) ?? itemIds.length;
    const status = pickString(payload, ["status", "state"]) ?? "pending";
    return { kind: "task", taskId, total, status };
  }

  const url = pickString(payload, ["pdf_url", "file_url", "download_url", "url", "file"]);
  if (url) {
    return { kind: "url", url, filename };
  }

  throw new Error(pickString(json, ["message", "error"]) ?? "Unexpected barcode response.");
}

/** `GET item/barcode-status/<task_id>/` — polls async barcode generation progress. */
export async function fetchBarcodeTaskStatus(taskId: string): Promise<BarcodeTaskStatusResult> {
  const res = await api.get<Blob>(ITEM_PATHS.barcodeStatus(taskId), {
    responseType: "blob",
    skipErrorToast: true,
  });
  const contentType = res.headers?.["content-type"];
  const filename = filenameFromDisposition(res.headers?.["content-disposition"], "barcodes.pdf");

  if (isPdfContentType(contentType)) {
    return {
      state: "completed",
      rawStatus: "completed",
      processed: null,
      total: null,
      percent: 100,
      blob: res.data,
      filename,
    };
  }

  const json = await parseBlobJson(res.data);
  const payload = asRecord(json.data ?? json);
  const rawStatus = (pickString(payload, ["status", "state"]) ?? "processing").toLowerCase();
  const processed = pickNumber(payload, ["processed", "completed", "current", "done", "generated_count"]);
  const total = pickNumber(payload, ["total", "total_items", "count"]);
  const percent = pickNumber(payload, ["progress", "percent", "percentage"]);
  const downloadUrl =
    pickString(payload, ["pdf_url", "file_url", "download_url", "url", "file"]) ?? undefined;
  const resultObj = asRecord(payload.result);
  const barcodes = parseBarcodesArray(payload.barcodes ?? resultObj.barcodes);
  const error = pickString(payload, ["error", "detail"]) ?? (json.success === false ? pickString(json, ["message"]) ?? undefined : undefined);

  if (
    rawStatus === "failed" ||
    rawStatus === "error" ||
    rawStatus === "failure" ||
    json.success === false
  ) {
    return {
      state: "failed",
      rawStatus,
      processed,
      total,
      percent,
      filename,
      error: error ?? "Barcode generation failed.",
    };
  }

  if (
    barcodes.length > 0 ||
    rawStatus === "completed" ||
    rawStatus === "complete" ||
    rawStatus === "done" ||
    rawStatus === "success" ||
    rawStatus === "ready" ||
    Boolean(downloadUrl)
  ) {
    return {
      state: "completed",
      rawStatus,
      processed,
      total,
      percent: 100,
      barcodes: barcodes.length > 0 ? barcodes : undefined,
      downloadUrl,
      filename,
    };
  }

  return {
    state: "running",
    rawStatus,
    processed,
    total,
    percent,
    filename,
  };
}
