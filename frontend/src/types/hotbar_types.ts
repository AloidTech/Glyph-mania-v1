/**
 * @file hotbar_types.ts
 * @description Types for the gameplay glyph hotbar and the mini drawing pad
 * that edits whatever occupies the active hotbar slot.
 */

import type { StrokeData } from 'atrament';
import type { WorkshopGlyph } from './glyph_types';

export const HOTBAR_SLOT_COUNT = 9;

// ===== Hotbar slots =====

/** A work-in-progress glyph that has not (yet) been recognised as solid. */
export interface GlyphDraft {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Atrament strokes in mini-pad coordinate space. */
  strokes: StrokeData[];
  /** Trimmed, background-removed snapshot used as the hotbar icon. */
  previewUrl?: string;
  /**
   * Set when a completed glyph was edited and the edits were saved without
   * re-casting. Keeps the last valid glyph so the edit can be reverted, and so
   * re-casting keeps the same glyph id/name.
   */
  sourceGlyph?: WorkshopGlyph;
}

export interface EmptyHotbarSlot {
  kind: 'empty';
}

export interface DraftHotbarSlot {
  kind: 'draft';
  draft: GlyphDraft;
}

export interface GlyphHotbarSlot {
  kind: 'glyph';
  glyph: WorkshopGlyph;
}

export type HotbarSlot = EmptyHotbarSlot | DraftHotbarSlot | GlyphHotbarSlot;
export type HotbarSlotKind = HotbarSlot['kind'];

export const EMPTY_SLOT: EmptyHotbarSlot = Object.freeze({ kind: 'empty' }) as EmptyHotbarSlot;

// ===== Mini drawing pad =====

/**
 * What the mini pad is doing right now.
 * - `empty`:   active slot has nothing in it; drawing is disabled.
 * - `loading`: pad is being cleared and the slot's strokes replayed; input is blocked.
 * - `drawing`: pad is live and edits belong to `slotIndex`.
 */
export type MiniPadPhase =
  | { status: 'empty'; slotIndex: number }
  | { status: 'loading'; slotIndex: number; source: Exclude<HotbarSlotKind, 'empty'> }
  | { status: 'drawing'; slotIndex: number; source: Exclude<HotbarSlotKind, 'empty'> };

export type MiniPadStatus = MiniPadPhase['status'];

/** Result of deciding what to do with the active slot when leaving it. */
export type SlotExitAction =
  | { type: 'none' }
  | { type: 'save-draft'; strokes: StrokeData[] }
  | { type: 'convert-to-draft'; strokes: StrokeData[]; sourceGlyph: WorkshopGlyph }
  | { type: 'revert-to-glyph'; glyph: WorkshopGlyph }
  | { type: 'delete' };
