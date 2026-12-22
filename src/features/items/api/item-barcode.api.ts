import api from "@/core/api/axios";
import { ITEM_PATHS } from "./item.paths";

export type BarcodeEntry = {
  id: number;
  name: string;
  value: string;
  barcode_field?: string;
  barcode_format?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

function parseBarcodes(raw: unknown): BarcodeEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item, index) => {
    const rec = asRecord(item);
    const name = str(rec.name);
    const value = str(rec.value) || name;
    if (!value) return [];
    const id = Number(rec.id);
    return [
      {
        id: Number.isFinite(id) ? id : index + 1,
        name,
        value,
        barcode_field: str(rec.barcode_field) || undefined,
        barcode_format: str(rec.barcode_format) || undefined,
      },
    ];
  });
}

/** `POST item/generate-barcodes/` with `{ item_ids }` — returns barcode metadata; the PDF is built client-side. */
export async function generateItemBarcodes(itemIds: number[]): Promise<BarcodeEntry[]> {
  const { data } = await api.post<unknown>(
    ITEM_PATHS.generateBarcodes,
    { item_ids: itemIds },
    { skipErrorToast: true },
  );
  const json = asRecord(data);
  if (json.success === false) {
    throw new Error(str(json.message) || "Failed to generate barcodes.");
  }
  const barcodes = parseBarcodes(asRecord(json.data ?? json).barcodes);
  if (barcodes.length === 0) {
    throw new Error(str(json.message) || "No barcodes were returned.");
  }
  return barcodes;
}
