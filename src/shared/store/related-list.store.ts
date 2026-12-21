"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { RegisteredRelatedSection } from "@/shared/components/entity/related-list-slots";

type RelatedListState = {
  /** Sections declared inside the current overview body (not persisted). */
  bodySections: RegisteredRelatedSection[];
  setBodySections: (sections: RegisteredRelatedSection[]) => void;
  /** Docked related-list panel beside detail overview (persisted). */
  panelOpen: boolean;
  /** Collapsed/expanded state per `${scope}:${sectionId}` (persisted). */
  sectionOpen: Record<string, boolean>;
  /** Section the user picked; the layout scrolls to it once mounted. */
  pendingSection: string | null;
  togglePanel: () => void;
  setPanelOpen: (open: boolean) => void;
  setSectionOpen: (key: string, open: boolean) => void;
  requestSection: (sectionId: string) => void;
  clearPendingSection: () => void;
};

export const useRelatedListStore = create<RelatedListState>()(
  persist(
    (set) => ({
      bodySections: [],
      setBodySections: (bodySections) => set({ bodySections }),
      panelOpen: true,
      sectionOpen: {},
      pendingSection: null,
      togglePanel: () => set((s) => ({ panelOpen: !s.panelOpen })),
      setPanelOpen: (panelOpen) => set({ panelOpen }),
      setSectionOpen: (key, open) =>
        set((s) => ({ sectionOpen: { ...s.sectionOpen, [key]: open } })),
      requestSection: (pendingSection) => set({ pendingSection }),
      clearPendingSection: () => set({ pendingSection: null }),
    }),
    {
      name: "onetrace.relatedList",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ panelOpen: s.panelOpen, sectionOpen: s.sectionOpen }),
    },
  ),
);
