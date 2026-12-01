/**
 * @file hotbar_store.ts
 * @description Single source of truth for the gameplay glyph hotbar.
 * Each of the 9 slots is empty, a draft, or a completed (castable) glyph.
 * The Phaser TestingGroundSideScene subscribes to this store directly, so
 * the scene always sees the same slot layout as the React hotbar.
 */

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { StrokeData } from 'atrament';
import type { WorkshopGlyph } from '../../types/glyph_types';
import {
  EMPTY_SLOT,
  HOTBAR_SLOT_COUNT,
  type GlyphDraft,
  type HotbarSlot,
} from '../../types/hotbar_types';
import { STARTER_TESTING_GLYPHS } from '../glyph_helpers/starter_glyphs';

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
      if (typeof window !== 'undefined') window.localStorage.setItem(name, value);
    } catch (err) {
      console.warn(`[hotbar_store] Failed to persist "${name}":`, err);
    }
  },
  removeItem: (name: string): void => {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(name);
    } catch {
      // ignore
    }
  },
};

// ===== Pure helpers =====

const clampIndex = (index: number) => Math.max(0, Math.min(HOTBAR_SLOT_COUNT - 1, Math.trunc(index)));

const createEmptySlots = (): HotbarSlot[] => Array.from({ length: HOTBAR_SLOT_COUNT }, () => EMPTY_SLOT);

const createStarterSlots = (): HotbarSlot[] => {
  const slots = createEmptySlots();
  STARTER_TESTING_GLYPHS.slice(0, HOTBAR_SLOT_COUNT).forEach((glyph, i) => {
    slots[i] = { kind: 'glyph', glyph };
  });
  return slots;
};

/** Ensures persisted/legacy data is always exactly HOTBAR_SLOT_COUNT valid slots and strips removed starter-* glyphs. */
const normalizeSlots = (slots: unknown): HotbarSlot[] => {
  const result = createEmptySlots();
  if (!Array.isArray(slots)) return result;
  for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
    const s = slots[i] as HotbarSlot | undefined;
    if (s?.kind === 'glyph' && s.glyph) {
      if (typeof s.glyph.id === 'string' && s.glyph.id.startsWith('starter-')) continue;
      result[i] = s;
    } else if (s?.kind === 'draft' && s.draft) {
      if (typeof s.draft.sourceGlyph?.id === 'string' && s.draft.sourceGlyph.id.startsWith('starter-')) continue;
      result[i] = s;
    }
  }
  return result;
};

const newDraftId = () => `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const createDraft = (partial?: Partial<GlyphDraft>): GlyphDraft => {
  const now = Date.now();
  return { id: newDraftId(), createdAt: now, updatedAt: now, strokes: [], ...partial };
};

export const findFirstEmptySlot = (slots: HotbarSlot[]): number | null => {
  const idx = slots.findIndex((s) => s.kind === 'empty');
  return idx === -1 ? null : idx;
};

/** Slot-aligned list of castable glyphs (drafts & empty slots map to null). */
export const selectCastableGlyphs = (slots: HotbarSlot[]): (WorkshopGlyph | null)[] =>
  slots.map((s) => (s.kind === 'glyph' ? s.glyph : null));

// ===== Store =====

export interface HotbarState {
  slots: HotbarSlot[];
  activeIndex: number;

  setActiveIndex: (index: number) => void;
  /** Places a new empty draft in `index` (must be empty). Returns the draft or null. */
  placeDraft: (index: number, draft?: GlyphDraft) => GlyphDraft | null;
  /** Updates strokes (and optionally preview) of the draft in `index`. */
  updateDraft: (index: number, patch: { strokes?: StrokeData[]; previewUrl?: string }) => void;
  /** Replaces whatever is in `index` with a completed glyph. */
  setGlyph: (index: number, glyph: WorkshopGlyph) => void;
  /** Replaces slot `index` wholesale (used for undo-remove and edit conversions). */
  setSlot: (index: number, slot: HotbarSlot) => void;
  clearSlot: (index: number) => HotbarSlot;
  /** Adds glyphs (e.g. from the Workshop loadout) into empty slots, skipping duplicates. */
  ingestGlyphs: (glyphs: WorkshopGlyph[]) => void;
  resetToStarters: () => void;
}

export const useHotbarStore = create<HotbarState>()(
  persist(
    (set, get) => {
      const writeSlot = (index: number, slot: HotbarSlot) => {
        const i = clampIndex(index);
        set((state) => {
          const slots = [...state.slots];
          slots[i] = slot;
          return { slots };
        });
      };

      return {
        slots: createStarterSlots(),
        activeIndex: 0,

        setActiveIndex: (index) => set({ activeIndex: clampIndex(index) }),

        placeDraft: (index, draft) => {
          const i = clampIndex(index);
          if (get().slots[i].kind !== 'empty') return null;
          const d = draft ?? createDraft();
          writeSlot(i, { kind: 'draft', draft: d });
          return d;
        },

        updateDraft: (index, patch) => {
          const i = clampIndex(index);
          const slot = get().slots[i];
          if (slot.kind !== 'draft') return;
          writeSlot(i, {
            kind: 'draft',
            draft: {
              ...slot.draft,
              ...(patch.strokes !== undefined ? { strokes: patch.strokes } : {}),
              ...(patch.previewUrl !== undefined ? { previewUrl: patch.previewUrl } : {}),
              updatedAt: Date.now(),
            },
          });
        },

        setGlyph: (index, glyph) => writeSlot(index, { kind: 'glyph', glyph }),

        setSlot: (index, slot) => writeSlot(index, slot),

        clearSlot: (index) => {
          const i = clampIndex(index);
          const previous = get().slots[i];
          writeSlot(i, EMPTY_SLOT);
          return previous;
        },

        ingestGlyphs: (glyphs) => {
          if (!glyphs?.length) return;
          set((state) => {
            const slots = [...state.slots];
            const present = new Set(
              slots.flatMap((s) =>
                s.kind === 'glyph' ? [s.glyph.id] : s.kind === 'draft' && s.draft.sourceGlyph ? [s.draft.sourceGlyph.id] : []
              )
            );
            for (const glyph of glyphs) {
              if (!glyph?.id || present.has(glyph.id)) continue;
              const empty = findFirstEmptySlot(slots);
              if (empty === null) break;
              slots[empty] = { kind: 'glyph', glyph };
              present.add(glyph.id);
            }
            return { slots };
          });
        },

        resetToStarters: () => set({ slots: createStarterSlots(), activeIndex: 0 }),
      };
    },
    {
      name: 'glyph-hotbar-slots',
      version: 2,
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ slots: state.slots, activeIndex: state.activeIndex }),
      migrate: (persistedState: any) => {
        const p = (persistedState ?? {}) as Partial<Pick<HotbarState, 'slots' | 'activeIndex'>>;
        return {
          slots: normalizeSlots(p.slots),
          activeIndex: typeof p.activeIndex === 'number' ? clampIndex(p.activeIndex) : 0,
        };
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<Pick<HotbarState, 'slots' | 'activeIndex'>>;
        return {
          ...current,
          slots: p.slots ? normalizeSlots(p.slots) : current.slots,
          activeIndex: typeof p.activeIndex === 'number' ? clampIndex(p.activeIndex) : current.activeIndex,
        };
      },
    }
  )
);
