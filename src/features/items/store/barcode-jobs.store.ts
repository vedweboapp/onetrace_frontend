import { create } from "zustand";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import {
  fetchBarcodeTaskStatus,
  generateItemBarcodes,
  triggerBarcodePdfDownload,
  type BarcodeEntry,
} from "../api/item-barcode.api";
import { openBarcodePrintSheet } from "../utils/barcode-sheet.util";

export type BarcodeJob = {
  taskId: string;
  status: string;
  processed: number;
  total: number;
  percent: number | null;
  dismissed: boolean;
  completed?: boolean;
  barcodes?: BarcodeEntry[];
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
  openCompletedSheet: (taskId: string) => void;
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
      jobs: state.jobs
        .filter((j) => !(j.taskId === taskId && j.completed))
        .map((j) => (j.taskId === taskId ? { ...j, dismissed: true } : j)),
    })),

  openCompletedSheet: (taskId) => {
    const job = get().jobs.find((j) => j.taskId === taskId);
    if (!job?.barcodes?.length) return;
    if (openBarcodePrintSheet(job.barcodes)) {
      set((state) => ({ jobs: state.jobs.filter((j) => j.taskId !== taskId) }));
    }
  },

  startGeneration: async (itemIds, labels) => {
    if (itemIds.length === 0 || get().starting) return;
    set({ starting: true });
    try {
      const result = await generateItemBarcodes(itemIds);
      if (result.kind === "barcodes") {
        const opened = openBarcodePrintSheet(result.barcodes);
        if (!opened) {
          const syncId = `sync-${Date.now()}`;
          set((state) => ({
            jobs: [
              ...state.jobs,
              {
                taskId: syncId,
                status: "completed",
                processed: result.total,
                total: result.total,
                percent: 100,
                dismissed: false,
                completed: true,
                barcodes: result.barcodes,
              },
            ],
          }));
        }
        toastSuccess(labels.readyToast);
        return;
      }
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
            if (res.barcodes && res.barcodes.length > 0) {
              const opened = openBarcodePrintSheet(res.barcodes);
              if (opened) {
                set((state) => ({ jobs: state.jobs.filter((j) => j.taskId !== taskId) }));
              } else {
                set((state) => ({
                  jobs: state.jobs.map((j) =>
                    j.taskId === taskId
                      ? {
                          ...j,
                          status: "completed",
                          processed: res.barcodes!.length,
                          total: res.total ?? res.barcodes!.length,
                          percent: 100,
                          completed: true,
                          dismissed: false,
                          barcodes: res.barcodes,
                        }
                      : j,
                  ),
                }));
              }
            } else {
              set((state) => ({ jobs: state.jobs.filter((j) => j.taskId !== taskId) }));
              if (res.blob) {
                triggerBarcodePdfDownload(res.blob, res.filename);
              } else if (res.downloadUrl) {
                triggerBarcodePdfDownload(res.downloadUrl, res.filename);
              }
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
