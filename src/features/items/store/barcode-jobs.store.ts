import { create } from "zustand";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { generateItemBarcodes } from "../api/item-barcode.api";
import { downloadBarcodeSheetPdf } from "../utils/barcode-sheet.util";

type BarcodeToastLabels = {
  readyToast: string;
  failedToast: string;
};

type BarcodeJobsState = {
  starting: boolean;
  startGeneration: (itemIds: number[], labels: BarcodeToastLabels) => Promise<void>;
};

export const useBarcodeJobsStore = create<BarcodeJobsState>((set, get) => ({
  starting: false,

  startGeneration: async (itemIds, labels) => {
    if (itemIds.length === 0 || get().starting) return;
    set({ starting: true });
    try {
      const barcodes = await generateItemBarcodes(itemIds);
      await downloadBarcodeSheetPdf(barcodes);
      toastSuccess(labels.readyToast);
    } catch (err) {
      toastApiError(err, labels.failedToast);
    } finally {
      set({ starting: false });
    }
  },
}));
