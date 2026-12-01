import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { AugmentorType, Element, FormType, PhenomenonShapeType, PositionType, SigilKind } from '../../types/glyph_types';
import { generateSigilId } from '../glyph_helpers/sigils';
import { fetchRemoteSigils, fetchAllSigilEffectOverrides, type SigilEffectOverride } from '../apis/api';
import { generateUUID } from '../uuid';
import { supabase } from '../supabase/supabase';

export interface AdminSigilItem {
  id: string;
  label: string;
  type: SigilKind;
  sigilType?: 'effector' | 'form' | 'position';  // NEW
  augmentorType?: AugmentorType;
  positionType?: PositionType;
  element?: Element;
  elementId?: string;  // NEW: FK to elements table  
  formType?: FormType;
  shapeType?: PhenomenonShapeType;
  radiusTiles?: number;
  penetrationCount?: number;
  hitDamageMultiplier?: number;
  tickDamageMultiplier?: number;
  intervalMultiplier?: number;
  durationMultiplier?: number;
  initialSpeedMultiplier?: number;
  accelerationMultiplier?: number;
  maxSpeedMultiplier?: number;
  baseLifetimeSeconds?: number;
  tier: number;
  description: string;
  coverAsset: string; // SVG path, image URL, or data URL
  textureKey?: string;
  baseHitDamage?: number;  // NEW: per-sigil hit damage
  createdAt: number;
  updatedAt: number;
}

export interface AdminSigilsState {
  drafts: Record<string, AdminSigilItem>;
  remoteSigils: AdminSigilItem[];
  sigils: AdminSigilItem[]; // Derived merged array (drafts override remote)
  sigilOverrides: Record<string, SigilEffectOverride[]>;
  isLoadingRemote: boolean;

  setRemoteSigils: (sigils: AdminSigilItem[]) => void;
  setSigilOverrides: (sigilId: string, overrides: SigilEffectOverride[]) => void;
  loadRemoteSigils: () => Promise<AdminSigilItem[]>;
  addSigil: (item: Omit<AdminSigilItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => AdminSigilItem;
  updateSigil: (id: string, partial: Partial<Omit<AdminSigilItem, 'id' | 'createdAt'>>) => void;
  renameSigil: (oldId: string, updated: AdminSigilItem) => void;
  deleteSigil: (id: string) => void;
  clearDraft: (id: string) => void; // call this after remote save
  getSigilById: (id: string) => AdminSigilItem | undefined;
  getSigilByLabel: (label: string) => AdminSigilItem | undefined;
  resetToDefaults: () => void;
}

// Hardcoded seed IDs that should no longer be injected as default drafts or foundational sigils
export const hardcodedSeedIds = new Set([
  'eff-fire',
  'eff-water',
  'eff-earth',
  'eff-air',
  'aug-position',
  'aug-form-dash',
  'aug-form-whirl',
  'aug-form-condense',
  'aug-form-compress',
]);

// Self-healing: Purge any bloated remoteSigils or hardcoded seed sigils from localStorage on load
if (typeof window !== 'undefined' && window.localStorage) {
  try {
    const raw = window.localStorage.getItem('glyph-admin-sigils-store');
    if (raw) {
      const parsed = JSON.parse(raw);
      let changed = false;

      // Critical fix: remove bloated remoteSigils array from localStorage to unblock quota
      if (parsed?.state?.remoteSigils) {
        delete parsed.state.remoteSigils;
        changed = true;
      }

      if (parsed?.state?.drafts) {
        for (const id of hardcodedSeedIds) {
          if (parsed.state.drafts[id]) {
            delete parsed.state.drafts[id];
            changed = true;
          }
        }
      }

      if (changed) {
        try {
          window.localStorage.setItem('glyph-admin-sigils-store', JSON.stringify(parsed));
        } catch (setErr) {
          console.warn('[admin_sigils_store] Failed to save sanitized state, clearing key to release quota:', setErr);
          window.localStorage.removeItem('glyph-admin-sigils-store');
        }
      }
    }
  } catch (err) {
    console.warn('[admin_sigils_store] Error inspecting existing localStorage, resetting key:', err);
    try {
      window.localStorage.removeItem('glyph-admin-sigils-store');
    } catch (_) {}
  }
}

// Resilient localStorage adapter that never throws QuotaExceededError
export const safeLocalStorage = {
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
      console.warn(`[admin_sigils_store] Quota exceeded or error saving "${name}" to localStorage:`, err);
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

const initialDrafts: Record<string, AdminSigilItem> = {};

// Helper to merge drafts and remote without any hardcoded seed sigils
const computeMergedSigils = (drafts: Record<string, AdminSigilItem>, remote: AdminSigilItem[]) => {
  const map = new Map<string, AdminSigilItem>();

  // Layer 1: Remote database records
  remote.forEach((s) => map.set(s.id, s));

  // Layer 2: Local drafts override everything (excluding hardcoded seed sigils)
  Object.values(drafts).forEach((s) => {
    if (!hardcodedSeedIds.has(s.id)) {
      map.set(s.id, s);
    }
  });

  return Array.from(map.values());
};

export const useAdminSigilsStore = create<AdminSigilsState>()(
  persist(
    (set, get) => ({
      drafts: initialDrafts,
      remoteSigils: [],
      sigils: [],
      sigilOverrides: {},
      isLoadingRemote: false,

      setRemoteSigils: (remoteSigils) => {
        set((state) => ({
          remoteSigils,
          sigils: computeMergedSigils(state.drafts, remoteSigils)
        }));
      },

      setSigilOverrides: (sigilId, overrides) => {
        set((state) => ({
          sigilOverrides: {
            ...state.sigilOverrides,
            [sigilId]: overrides,
          },
        }));
      },

      loadRemoteSigils: async () => {
        set({ isLoadingRemote: true });
        try {
          const [remoteSigils, sigilOverrides] = await Promise.all([
            fetchRemoteSigils(),
            fetchAllSigilEffectOverrides(),
          ]);
          set((state) => ({
            remoteSigils,
            sigilOverrides,
            sigils: computeMergedSigils(state.drafts, remoteSigils),
            isLoadingRemote: false,
          }));
          return remoteSigils;
        } catch (err) {
          set({ isLoadingRemote: false });
          throw err;
        }
      },

      addSigil: (item) => {
        const id = item.id || generateSigilId(item.label, item.type, item.augmentorType);
        const newItem: AdminSigilItem = {
          ...item,
          id,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        set((state) => {
          const newDrafts = { ...state.drafts, [id]: newItem };
          return {
            drafts: newDrafts,
            sigils: computeMergedSigils(newDrafts, state.remoteSigils)
          };
        });

        return newItem;
      },

      updateSigil: (id, partial) => {
        set((state) => {
          // If it doesn't exist in drafts, copy it from remote first
          let existing = state.drafts[id];
          if (!existing) {
            existing = state.remoteSigils.find(s => s.id === id) as AdminSigilItem;
          }
          if (!existing) return state;

          const updated = { ...existing, ...partial, updatedAt: Date.now() };
          const newDrafts = { ...state.drafts, [id]: updated };
          return {
            drafts: newDrafts,
            sigils: computeMergedSigils(newDrafts, state.remoteSigils)
          };
        });
      },

      renameSigil: (oldId, updated) => {
        set((state) => {
          const newDrafts = { ...state.drafts };
          delete newDrafts[oldId];
          newDrafts[updated.id] = { ...updated, updatedAt: Date.now() };
          const newRemote = state.remoteSigils.filter((s) => s.id !== oldId);
          return {
            drafts: newDrafts,
            remoteSigils: newRemote,
            sigils: computeMergedSigils(newDrafts, newRemote),
          };
        });
      },

      deleteSigil: (id) => {
        set((state) => {
          const newDrafts = { ...state.drafts };
          delete newDrafts[id];
          return {
            drafts: newDrafts,
            sigils: computeMergedSigils(newDrafts, state.remoteSigils)
          };
        });
      },

      clearDraft: (id) => {
        set((state) => {
          const newDrafts = { ...state.drafts };
          delete newDrafts[id];
          return {
            drafts: newDrafts,
            sigils: computeMergedSigils(newDrafts, state.remoteSigils)
          };
        });
      },

      getSigilById: (id) => {
        return get().sigils.find((s) => s.id === id);
      },

      getSigilByLabel: (label) => {
        const query = label.trim().toLowerCase();
        return get().sigils.find(
          (s) => s.label.toLowerCase() === query || s.id.toLowerCase() === query
        );
      },

      resetToDefaults: () => {
        set({
          drafts: {},
          remoteSigils: [],
          sigils: [],
        });
      },
    }),
    {
      name: 'glyph-admin-sigils-store',
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({ drafts: state.drafts }),
      merge: (persistedState: any, currentState: AdminSigilsState) => {
        const rawDrafts = (persistedState as any)?.drafts || {};
        const cleanDrafts: Record<string, AdminSigilItem> = {};
        for (const [id, item] of Object.entries(rawDrafts)) {
          if (!hardcodedSeedIds.has(id)) {
            cleanDrafts[id] = item as AdminSigilItem;
          }
        }
        return {
          ...currentState,
          drafts: cleanDrafts,
          sigils: computeMergedSigils(cleanDrafts, currentState.remoteSigils),
        };
      },
    }
  )
);

// ===== Supabase Realtime Subscription =====

let sigilsRealtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let sigilsSubscriberCount = 0;
let sigilsCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let hasWarnedSigilsRealtimeError = false;

/**
 * Subscribes to Supabase realtime changes on the `sigils` table.
 * On INSERT/UPDATE/DELETE, refetches the full sigil catalog and updates the store.
 * Uses reference counting and debounced teardown to survive React StrictMode double-mounts cleanly.
 */
export function subscribeToRealtimeSigils(): () => void {
  sigilsSubscriberCount += 1;
  if (sigilsCleanupTimer !== null) {
    clearTimeout(sigilsCleanupTimer);
    sigilsCleanupTimer = null;
  }

  if (!sigilsRealtimeChannel) {
    sigilsRealtimeChannel = supabase
      .channel('sigils-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sigils' },
        async (payload) => {
          console.log('[admin_sigils_store] Realtime sigils change:', payload.eventType);
          try {
            await useAdminSigilsStore.getState().loadRemoteSigils();
          } catch (err) {
            console.warn('[admin_sigils_store] Failed to reload sigils after realtime event:', err);
          }
        }
      )
      .subscribe((status, err) => {
        if (sigilsSubscriberCount <= 0) return;
        if (status === 'SUBSCRIBED') {
          hasWarnedSigilsRealtimeError = false;
          console.log('[admin_sigils_store] Realtime sigils subscription active.');
        } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !hasWarnedSigilsRealtimeError) {
          hasWarnedSigilsRealtimeError = true;
          console.warn(
            '[admin_sigils_store] Realtime sync unavailable (using REST fallback).',
            err?.message ?? ''
          );
        }
      });
  }

  return () => {
    sigilsSubscriberCount = Math.max(0, sigilsSubscriberCount - 1);
    if (sigilsSubscriberCount === 0 && sigilsCleanupTimer === null) {
      sigilsCleanupTimer = setTimeout(() => {
        sigilsCleanupTimer = null;
        if (sigilsSubscriberCount === 0 && sigilsRealtimeChannel) {
          const ch = sigilsRealtimeChannel;
          sigilsRealtimeChannel = null;
          void supabase.removeChannel(ch);
        }
      }, 150);
    }
  };
}
