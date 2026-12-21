import { create } from "zustand";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import {
  fetchBarcodeTaskStatus,
  generateItemBarcodes,
  triggerBarcodePdfDownload,
} from "../api/item-barcode.api";

export type BarcodeJob = {
  taskId: string;
  status: string;
  processed: number;
  total: number;
  percent: number | null;
  dismissed: boolean;
};

type BarcodeToastLabels = {
  readyToast: string;
  startedToast: string;
  failedToast: string;
};

type BarcodeJobsState = {
  jobs: BarcodeJob[];
  starting: boolean;
  startGeneration: (itemIds: number[], labels: BarcodeToastLabels) => Promise<void>;
  dismissJob: (taskId: string) => void;
};

const POLL_INTERVAL_MS = 2500;
const pollTimers = new Map<string, ReturnType<typeof setInterval>>();

function stopPolling(taskId: string) {
  const timer = pollTimers.get(taskId);
  if (timer) {
    clearInterval(timer);
    pollTimers.delete(taskId);
  }
}

export const useBarcodeJobsStore = create<BarcodeJobsState>((set, get) => ({
  jobs: [],
  starting: false,

  dismissJob: (taskId) =>
    set((state) => ({
      jobs: state.jobs.map((j) => (j.taskId === taskId ? { ...j, dismissed: true } : j)),
    })),

  startGeneration: async (itemIds, labels) => {
    if (itemIds.length === 0 || get().starting) return;
    set({ starting: true });
    try {
      const result = await generateItemBarcodes(itemIds);
      if (result.kind === "pdf") {
        triggerBarcodePdfDownload(result.blob, result.filename);
        toastSuccess(labels.readyToast);
        return;
      }
      if (result.kind === "url") {
        triggerBarcodePdfDownload(result.url, result.filename);
        toastSuccess(labels.readyToast);
        return;
      }

      const { taskId, total, status } = result;
      set((state) => ({
        jobs: [
          ...state.jobs.filter((j) => j.taskId !== taskId),
          { taskId, status, processed: 0, total, percent: null, dismissed: false },
        ],
      }));
      toastSuccess(labels.startedToast);

      stopPolling(taskId);
      let inFlight = false;
      const poll = async () => {
        if (inFlight) return;
        inFlight = true;
        try {
          const res = await fetchBarcodeTaskStatus(taskId);
          if (res.state === "completed") {
            stopPolling(taskId);
            set((state) => ({ jobs: state.jobs.filter((j) => j.taskId !== taskId) }));
            if (res.blob) {
              triggerBarcodePdfDownload(res.blob, res.filename);
            } else if (res.downloadUrl) {
              triggerBarcodePdfDownload(res.downloadUrl, res.filename);
            }
            toastSuccess(labels.readyToast);
            return;
          }
          if (res.state === "failed") {
            stopPolling(taskId);
            set((state) => ({ jobs: state.jobs.filter((j) => j.taskId !== taskId) }));
            toastApiError(new Error(res.error ?? labels.failedToast), labels.failedToast);
            return;
          }
          set((state) => ({
            jobs: state.jobs.map((j) =>
              j.taskId === taskId
                ? {
                    ...j,
                    status: res.rawStatus,
                    processed: res.processed ?? j.processed,
                    total: res.total ?? j.total,
                    percent: res.percent ?? j.percent,
                  }
                : j,
            ),
          }));
        } catch (err) {
          stopPolling(taskId);
          set((state) => ({ jobs: state.jobs.filter((j) => j.taskId !== taskId) }));
          toastApiError(err, labels.failedToast);
        } finally {
          inFlight = false;
        }
      };

      const timer = setInterval(() => void poll(), POLL_INTERVAL_MS);
      pollTimers.set(taskId, timer);
      void poll();
    } catch (err) {
      toastApiError(err, labels.failedToast);
    } finally {
      set({ starting: false });
    }
  },
}));
