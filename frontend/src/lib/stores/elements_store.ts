import { create } from 'zustand';
import { supabase } from '../supabase/supabase';
import { fetchElements } from '../apis/api';

export interface ElementItem {
  id: string;         // 'FIRE', 'WATER', etc.
  label: string;
  primaryColor: string;
  secondaryColor: string;
  particleVfxKey: string;
  baseHitDamage: number;
}

export interface ElementEffectItem {
  id: number;
  elementId: string;
  effectType: string;
  baseTickDamage: number;
  intervalTicks: number;
  durationTicks: number;
  baseMagnitude: number | null;
}

export interface ElementsState {
  elements: ElementItem[];
  effects: ElementEffectItem[];
  isLoading: boolean;
  loadElements: () => Promise<void>;
  getElementById: (id: string) => ElementItem | undefined;
  getEffectsForElement: (elementId: string) => ElementEffectItem[];
}

export const useElementsStore = create<ElementsState>()((set, get) => ({
  elements: [],
  effects: [],
  isLoading: false,

  loadElements: async () => {
    set({ isLoading: true });
    try {
      const { elements, effects } = await fetchElements();
      set({ elements, effects, isLoading: false });
    } catch (err) {
      console.error('[elements_store] Error loading elements:', err);
      set({ isLoading: false });
      throw err;
    }
  },

  getElementById: (id: string) => {
    return get().elements.find((e) => e.id === id);
  },

  getEffectsForElement: (elementId: string) => {
    return get().effects.filter((e) => e.elementId === elementId);
  },
}));

// ===== Supabase Realtime Subscription =====

let elementsRealtimeChannel: ReturnType<typeof supabase.channel> | null = null;
let elementsSubscriberCount = 0;
let elementsCleanupTimer: ReturnType<typeof setTimeout> | null = null;
let hasWarnedElementsRealtimeError = false;

export function subscribeToRealtimeElements(): () => void {
  elementsSubscriberCount += 1;
  if (elementsCleanupTimer !== null) {
    clearTimeout(elementsCleanupTimer);
    elementsCleanupTimer = null;
  }

  if (!elementsRealtimeChannel) {
    elementsRealtimeChannel = supabase
      .channel('elements-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'elements' },
        async (payload) => {
          console.log('[elements_store] Realtime elements change:', payload.eventType);
          try {
            await useElementsStore.getState().loadElements();
          } catch (err) {
            console.warn('[elements_store] Failed to reload elements after realtime event:', err);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'element_effects' },
        async (payload) => {
          console.log('[elements_store] Realtime element_effects change:', payload.eventType);
          try {
            await useElementsStore.getState().loadElements();
          } catch (err) {
            console.warn('[elements_store] Failed to reload element effects after realtime event:', err);
          }
        }
      )
      .subscribe((status, err) => {
        if (elementsSubscriberCount <= 0) return;
        if (status === 'SUBSCRIBED') {
          hasWarnedElementsRealtimeError = false;
          console.log('[elements_store] Realtime elements subscription active.');
        } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !hasWarnedElementsRealtimeError) {
          hasWarnedElementsRealtimeError = true;
          console.warn(
            '[elements_store] Realtime sync unavailable (using REST fallback).',
            err?.message ?? ''
          );
        }
      });
  }

  return () => {
    elementsSubscriberCount = Math.max(0, elementsSubscriberCount - 1);
    if (elementsSubscriberCount === 0 && elementsCleanupTimer === null) {
      elementsCleanupTimer = setTimeout(() => {
        elementsCleanupTimer = null;
        if (elementsSubscriberCount === 0 && elementsRealtimeChannel) {
          const ch = elementsRealtimeChannel;
          elementsRealtimeChannel = null;
          void supabase.removeChannel(ch);
        }
      }, 150);
    }
  };
}
