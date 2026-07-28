import { create } from "zustand";

// UI-only state (docs/ARCHITECTURE.md §2): which "Advance" step is
// selected in the dashboard controls. Never simulation truth — that always
// comes from the server via TanStack Query.
export type AdvanceStep = 1 | 7 | 30;

interface DashboardUiState {
  advanceStep: AdvanceStep;
  setAdvanceStep: (step: AdvanceStep) => void;
}

export const useDashboardUiStore = create<DashboardUiState>((set) => ({
  advanceStep: 1,
  setAdvanceStep: (advanceStep) => set({ advanceStep }),
}));
