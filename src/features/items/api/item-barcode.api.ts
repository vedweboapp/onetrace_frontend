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

const DEFAULT_PAGE_SIZE = 100;
const PAGE_FETCH_CONCURRENCY = 6;
const MAX_FALLBACK_PAGES = 500;

type BarcodePageResult = {
  barcodes: BarcodeEntry[];
  currentPage: number;
  totalPages: number;
  hasNext: boolean;
  message: string;
};

async function fetchBarcodePage(
  itemIds: number[],
  page: number,
  pageSize: number,
): Promise<BarcodePageResult> {
  const { data } = await api.post<unknown>(
    ITEM_PATHS.generateBarcodes,
    { item_ids: itemIds },
    { params: { page, page_size: pageSize }, skipErrorToast: true },
  );
  const json = asRecord(data);
  if (json.success === false) {
    throw new Error(str(json.message) || "Failed to generate barcodes.");
  }
  const payload = asRecord(json.data ?? json);
  const pagination = asRecord(json.pagination ?? payload.pagination);
  const currentPage = Math.max(1, Number(pagination.current_page) || page);
  const totalPages = Math.max(currentPage, Number(pagination.total_pages) || 1);
  const hasNext = Boolean(str(pagination.next)) || currentPage < totalPages;
  return {
    barcodes: parseBarcodes(payload.barcodes),
    currentPage,
    totalPages,
    hasNext,
    message: str(json.message),
  };
}

/** `POST item/generate-barcodes/` with `{ item_ids }` — fetches all paginated barcode metadata; the PDF is built client-side. */
export async function generateItemBarcodes(itemIds: number[]): Promise<BarcodeEntry[]> {
  const firstPage = await fetchBarcodePage(itemIds, 1, DEFAULT_PAGE_SIZE);
  const allBarcodes: BarcodeEntry[] = [...firstPage.barcodes];

  if (firstPage.totalPages > 1) {
    const remainingPages = Array.from(
      { length: firstPage.totalPages - 1 },
      (_, idx) => idx + 2,
    );
    for (let i = 0; i < remainingPages.length; i += PAGE_FETCH_CONCURRENCY) {
      const batch = remainingPages.slice(i, i + PAGE_FETCH_CONCURRENCY);
      const results = await Promise.all(
        batch.map((page) => fetchBarcodePage(itemIds, page, DEFAULT_PAGE_SIZE)),
      );
      for (const res of results) {
        allBarcodes.push(...res.barcodes);
      }
    }
  } else if (firstPage.hasNext) {
    let nextPage = firstPage.currentPage + 1;
    let hasMore = true;
    while (hasMore && nextPage <= MAX_FALLBACK_PAGES) {
      const res = await fetchBarcodePage(itemIds, nextPage, DEFAULT_PAGE_SIZE);
      allBarcodes.push(...res.barcodes);
      hasMore = res.hasNext && res.barcodes.length > 0;
      nextPage += 1;
    }
  }

  if (allBarcodes.length === 0) {
    throw new Error(firstPage.message || "No barcodes were returned.");
  }
  return allBarcodes;
}
