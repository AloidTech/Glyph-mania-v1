import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { Stroke } from '../../types/glyph_types';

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
      console.warn(`[store] Quota exceeded or error saving "${name}" to localStorage:`, err);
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

export type ScreenState = 'MAIN_MENU' | 'SETTINGS' | 'IN_GAME' | 'PAUSED' | 'TESTING_GROUND';

export interface KeybindsConfig {
  toggleMiniPad: string;
  aimGlyph: string;
  placeGlyph: string;
  holdCancelGlyph: string;
  pickupGlyph: string;
  jump: string;
  moveLeft: string;
  moveRight: string;
}

export type KeybindAction = keyof KeybindsConfig;

export const DEFAULT_KEYBINDS: KeybindsConfig = {
  toggleMiniPad: 'q',
  aimGlyph: 'r',
  placeGlyph: 'g',
  holdCancelGlyph: 'f',
  pickupGlyph: 'e',
  jump: ' ',
  moveLeft: 'a',
  moveRight: 'd',
};

/** Formats a stored KeyboardEvent.key string into a human-readable badge label. */
export function formatKeybindDisplay(key: string | undefined, lowercaseSingle = false): string {
  if (!key) return 'Unbound';
  if (key === ' ' || key === 'Spacebar' || key.toLowerCase() === 'space') {
    return lowercaseSingle ? 'space' : 'Space';
  }
  if (key === 'Escape') return lowercaseSingle ? 'esc' : 'Esc';
  if (key === 'ArrowUp') return lowercaseSingle ? 'up' : 'Up';
  if (key === 'ArrowDown') return lowercaseSingle ? 'down' : 'Down';
  if (key === 'ArrowLeft') return lowercaseSingle ? 'left' : 'Left';
  if (key === 'ArrowRight') return lowercaseSingle ? 'right' : 'Right';
  if (key === '`') return '`';
  if (key.length === 1) {
    return lowercaseSingle ? key.toLowerCase() : key.toUpperCase();
  }
  return lowercaseSingle ? key.toLowerCase() : key;
}

/** Checks whether a KeyboardEvent matches a stored keybind value. */
export function matchesKeybind(e: KeyboardEvent, boundKey: string | undefined): boolean {
  if (!boundKey) return false;
  if (boundKey === ' ' || boundKey.toLowerCase() === 'space') {
    return e.key === ' ' || e.code === 'Space';
  }
  return e.key.toLowerCase() === boundKey.toLowerCase();
}

export interface SettingsState {
  masterVolume: number;
  sfxVolume: number;
  sfxEnabled: boolean;
  keybinds: KeybindsConfig;
}

export interface GameState {
  activeScreen: ScreenState;
  isSettingsModalOpen: boolean;
  settings: SettingsState;
  selectedTestingGlyphs: any[];
  testingGroundMode: 'SIDE_VIEW';
  glyphHeldState: 'none' | 'aim' | 'place' | 'held';

  // Navigation & Actions
  setScreen: (screen: ScreenState) => void;
  setSettingsModalOpen: (open: boolean) => void;
  startNewGame: () => void;
  resetGameSession: () => void;
  updateSettings: (partial: Partial<SettingsState>) => void;
  updateKeybind: (action: KeybindAction, key: string) => void;
  resetKeybinds: () => void;
  setSelectedTestingGlyphs: (glyphs: any[]) => void;
  startTestingGround: (glyphs: any[]) => void;
  setTestingGroundMode: (mode: 'SIDE_VIEW') => void;
  setGlyphHeldState: (state: 'none' | 'aim' | 'place' | 'held') => void;
}

export interface WorkShopState {
  selectedTool: string;
  strokes: Stroke[];
  redoStack: Stroke[];

  setSelectedTool: (tool: string) => void;
  addStroke: (stroke: Stroke) => void;
  undo: () => void;
  redo: () => void;
  clearStrokes: () => void;
}

export const useWorkShopStore = create<WorkShopState>()(
  persist(
    (set) => ({
      selectedTool: 'pen',
      strokes: [],
      redoStack: [],

      setSelectedTool: (tool: string) => set({ selectedTool: tool }),

      addStroke: (stroke: Stroke) =>
        set((state) => ({
          strokes: [...state.strokes, stroke],
          redoStack: [], // Clear redo stack on new action
        })),

      undo: () =>
        set((state) => {
          if (state.strokes.length === 0) return state;
          const lastStroke = state.strokes[state.strokes.length - 1];
          return {
            strokes: state.strokes.slice(0, -1),
            redoStack: [...state.redoStack, lastStroke],
          };
        }),

      redo: () =>
        set((state) => {
          if (state.redoStack.length === 0) return state;
          const strokeToRedo = state.redoStack[state.redoStack.length - 1];
          return {
            strokes: [...state.strokes, strokeToRedo],
            redoStack: state.redoStack.slice(0, -1),
          };
        }),

      clearStrokes: () => set({ strokes: [], redoStack: [] }),
    }),
    {
      name: 'workshop-store-storage',
      partialize: (state) => ({
        selectedTool: state.selectedTool,
      }),
    }
  )
);

export const useGameStore = create<GameState>()(
  persist(
    (set) => ({
      activeScreen: 'MAIN_MENU',
      isSettingsModalOpen: false,
      selectedTestingGlyphs: [],
      testingGroundMode: 'SIDE_VIEW',
      glyphHeldState: 'none',

      settings: {
        masterVolume: 80,
        sfxVolume: 85,
        sfxEnabled: true,
        keybinds: { ...DEFAULT_KEYBINDS },
      },

      setScreen: (screen) => set({ activeScreen: screen, isSettingsModalOpen: false }),

      setSettingsModalOpen: (open) => set({ isSettingsModalOpen: open }),

      startNewGame: () => set({ activeScreen: 'IN_GAME', isSettingsModalOpen: false }),

      resetGameSession: () => set({ activeScreen: 'MAIN_MENU', isSettingsModalOpen: false }),

      updateSettings: (partial) => {
        set((state) => ({
          settings: {
            ...state.settings,
            ...partial,
            keybinds: {
              ...DEFAULT_KEYBINDS,
              ...(state.settings.keybinds ?? {}),
              ...(partial.keybinds ?? {}),
            },
          },
        }));
      },

      updateKeybind: (action, key) => {
        set((state) => ({
          settings: {
            ...state.settings,
            keybinds: {
              ...DEFAULT_KEYBINDS,
              ...(state.settings.keybinds ?? {}),
              [action]: key,
            },
          },
        }));
      },

      resetKeybinds: () => {
        set((state) => ({
          settings: {
            ...state.settings,
            keybinds: { ...DEFAULT_KEYBINDS },
          },
        }));
      },

      setSelectedTestingGlyphs: (glyphs) => set({ selectedTestingGlyphs: glyphs }),

      startTestingGround: (glyphs) => set({
        selectedTestingGlyphs: glyphs,
        activeScreen: 'TESTING_GROUND',
        isSettingsModalOpen: false,
      }),

      setTestingGroundMode: (mode) => set({ testingGroundMode: mode }),
      setGlyphHeldState: (state) => set({ glyphHeldState: state }),
    }),
    {
      name: 'game-store-storage',
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        settings: state.settings,
        selectedTestingGlyphs: state.selectedTestingGlyphs,
      }),
      merge: (persistedState: any, currentState) => {
        const persistedSettings = persistedState?.settings ?? {};
        return {
          ...currentState,
          ...(persistedState ?? {}),
          isSettingsModalOpen: false,
          settings: {
            ...currentState.settings,
            ...persistedSettings,
            keybinds: {
              ...DEFAULT_KEYBINDS,
              ...(persistedSettings.keybinds ?? {}),
            },
          },
        };
      },
    }
  )
);
