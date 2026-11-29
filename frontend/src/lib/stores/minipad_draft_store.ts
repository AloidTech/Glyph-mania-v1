import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

const safeLocalStorage = {
  getItem: (name: string): string | null => {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(name, value);
      }
    } catch (err) {
      console.warn(`[minipad_draft_store] Quota exceeded or error saving "${name}" to localStorage:`, err);
    }
  },
  removeItem: (name: string): void => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(name);
      }
    } catch {
      // ignore
    }
  },
};

/**
 * UI-only state for the mini drawing pad.
 * Stroke/draft content now lives in the hotbar store (one draft per hotbar slot),
 * so this store only remembers whether the parchment scroll is rolled up.
 */
export interface MiniPadUiState {
  /** Whether the parchment scroll is currently rolled up */
  isClosed: boolean;
  setIsClosed: (isClosed: boolean) => void;
}

export const useMiniPadDraftStore = create<MiniPadUiState>()(
  persist(
    (set) => ({
      isClosed: false,
      setIsClosed: (isClosed) => set({ isClosed }),
    }),
    {
      name: 'minipad-live-drawing-session',
      version: 2,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ isClosed: state.isClosed }),
      // Drop legacy activeStrokes/activeGlyph payloads from v1
      migrate: (persisted) =>
        ({ isClosed: Boolean((persisted as { isClosed?: boolean } | null)?.isClosed) }) as MiniPadUiState,
    }
  )
);
