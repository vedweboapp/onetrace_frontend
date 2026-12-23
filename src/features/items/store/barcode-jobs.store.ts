import { create } from "zustand";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { generateItemBarcodes } from "../api/item-barcode.api";
import type { BarcodeLabelTemplate } from "../store/barcode-templates.store";
import { downloadBarcodeSheetPdf } from "../utils/barcode-sheet.util";

type BarcodeToastLabels = {
  readyToast: string;
  failedToast: string;
};

type BarcodeJobsState = {
  starting: boolean;
  startGeneration: (
    itemIds: number[],
    labels: BarcodeToastLabels,
    template?: BarcodeLabelTemplate,
  ) => Promise<void>;
};

export const useBarcodeJobsStore = create<BarcodeJobsState>((set, get) => ({
  starting: false,

  startGeneration: async (itemIds, labels, template) => {
    if (itemIds.length === 0 || get().starting) return;
    set({ starting: true });
    const previewWindow = typeof window !== "undefined" ? window.open("", "_blank") : null;
    if (previewWindow && !previewWindow.closed) {
      try {
        previewWindow.document.title = "Generating Barcodes...";
        previewWindow.document.body.innerHTML =
          '<div style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;color:#334155;font-size:14px;">Generating barcode PDF, please wait...</div>';
      } catch {
        // Ignore document write errors
      }
    }
    try {
      const barcodes = await generateItemBarcodes(itemIds);
      await downloadBarcodeSheetPdf(barcodes, previewWindow, template);
      toastSuccess(labels.readyToast);
    } catch (err) {
      if (previewWindow && !previewWindow.closed) {
        previewWindow.close();
      }
      toastApiError(err, labels.failedToast);
    } finally {
      set({ starting: false });
    }
  },
}));
