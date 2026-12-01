/**
 * @file GlyphHotbar.tsx
 * @description Mage UI bottom glyph inventory selector hotbar.
 * Displays 9 HotbarSlot entries (empty, draft, or castable glyph), supports
 * number keys (1-9) and mouse wheel selection, quick slot removal (× button or right-click),
 * and a "+" action that opens a new draft in the leftmost empty slot.
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  PlusIcon,
  SparkleIcon,
  PencilSimpleLineIcon,
  XIcon,
} from '@phosphor-icons/react';
import { useGameStore } from '../../lib/stores/store';
import { findFirstEmptySlot } from '../../lib/stores/hotbar_store';
import { HOTBAR_SLOT_COUNT, type HotbarSlot } from '../../types/hotbar_types';
import { STARTER_TESTING_GLYPHS } from '../../lib/glyph_helpers/starter_glyphs';

export { STARTER_TESTING_GLYPHS };

const ELEMENT_COLORS: Record<string, string> = {
  fire: '#ef4444',
  water: '#38bdf8',
  earth: '#10b981',
  air: '#a855f7',
  light: '#fde047',
  shadow: '#6366f1',
};

export interface GlyphHotbarProps {
  slots: HotbarSlot[];
  activeIndex: number;
  onSelectSlot: (index: number) => void;
  onCreateDraftInFirstEmpty: () => void;
  onRemoveSlot: (index: number) => void;
}

export const GlyphHotbar: React.FC<GlyphHotbarProps> = ({
  slots,
  activeIndex,
  onSelectSlot,
  onCreateDraftInFirstEmpty,
  onRemoveSlot,
}) => {
  const glyphHeldState = useGameStore((state) => state.glyphHeldState);

  const [bannerVisible, setBannerVisible] = useState(true);
  const bannerTimeoutRef = useRef<number | null>(null);

  const showBannerTemporarily = useCallback(() => {
    setBannerVisible(true);
    if (bannerTimeoutRef.current) clearTimeout(bannerTimeoutRef.current);
    bannerTimeoutRef.current = window.setTimeout(() => {
      setBannerVisible(false);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimeoutRef.current) clearTimeout(bannerTimeoutRef.current);
    };
  }, []);

  const activeSlot: HotbarSlot = slots[activeIndex] ?? { kind: 'empty' };
  const activeSlotKey =
    activeSlot.kind === 'glyph'
      ? `glyph:${activeSlot.glyph.id}`
      : activeSlot.kind === 'draft'
      ? `draft:${activeSlot.draft.id}`
      : 'empty';

  useEffect(() => {
    showBannerTemporarily();
  }, [activeIndex, activeSlotKey, showBannerTemporarily]);

  const selectSlot = useCallback(
    (index: number) => {
      const boundedIndex = Math.max(0, Math.min(HOTBAR_SLOT_COUNT - 1, index));
      showBannerTemporarily();
      onSelectSlot(boundedIndex);
    },
    [onSelectSlot, showBannerTemporarily]
  );

  // Keyboard number keys 1 through 9
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeElement = document.activeElement;
      if (
        activeElement &&
        (activeElement.tagName === 'INPUT' ||
          activeElement.tagName === 'TEXTAREA' ||
          (activeElement as HTMLElement).isContentEditable)
      ) {
        return;
      }

      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= HOTBAR_SLOT_COUNT) {
        e.preventDefault();
        selectSlot(num - 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectSlot]);

  // Mouse wheel scroll to cycle active slot
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.deltaY > 0) {
        selectSlot((activeIndex + 1) % HOTBAR_SLOT_COUNT);
      } else if (e.deltaY < 0) {
        selectSlot((activeIndex - 1 + HOTBAR_SLOT_COUNT) % HOTBAR_SLOT_COUNT);
      }
    },
    [activeIndex, selectSlot]
  );

  const isFull = findFirstEmptySlot(slots) === null;

  return (
    <div className="gameplay-hotbar-container" onWheel={handleWheel}>
      {/* Floating Active Slot Banner above hotbar */}
      {bannerVisible && activeSlot.kind !== 'empty' && (
        <div className="gameplay-hotbar-label-banner">
          {activeSlot.kind === 'glyph' ? (
            <>
              <span
                className="gameplay-hotbar-label-element"
                style={{ color: ELEMENT_COLORS[activeSlot.glyph.element] || '#38bdf8' }}
              >
                {activeSlot.glyph.element}
              </span>
              <span className="gameplay-hotbar-label-text">{activeSlot.glyph.name}</span>
            </>
          ) : (
            <>
              <span
                className="gameplay-hotbar-label-element"
                style={{ color: '#f59e0b' }}
              >
                DRAFT
              </span>
              <span className="gameplay-hotbar-label-text">
                {activeSlot.draft.sourceGlyph
                  ? `${activeSlot.draft.sourceGlyph.name} (Edited)`
                  : `Draft · Slot ${activeIndex + 1}`}
              </span>
            </>
          )}
        </div>
      )}

      {/* Main 9-Slot Hotbar Strip */}
      <div className="gameplay-hotbar-strip">
        {Array.from({ length: HOTBAR_SLOT_COUNT }).map((_, i) => {
          const slot: HotbarSlot = slots[i] ?? { kind: 'empty' };
          const isActive = i === activeIndex;
          const isSlotActiveMode =
            isActive &&
            slot.kind === 'glyph' &&
            (glyphHeldState === 'aim' || glyphHeldState === 'place' || glyphHeldState === 'held');

          const slotTitle =
            slot.kind === 'glyph'
              ? `${slot.glyph.name} (${String(slot.glyph.element).toUpperCase()}) - Press [${i + 1}] · Right-click to remove`
              : slot.kind === 'draft'
              ? `Draft · Slot ${i + 1} - Press [${i + 1}] · Right-click to discard`
              : `Slot ${i + 1} (Empty) - Press [${i + 1}]`;

          const slotClassNames = [
            'gameplay-hotbar-slot',
            slot.kind === 'empty' ? 'is-empty' : 'has-item',
            slot.kind === 'draft' ? 'is-draft' : '',
            isActive ? 'is-active' : '',
            isSlotActiveMode ? 'is-held is-aiming' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <div
              key={`hotbar-slot-${i}`}
              className={slotClassNames}
              onClick={() => selectSlot(i)}
              onContextMenu={(e) => {
                if (slot.kind !== 'empty') {
                  e.preventDefault();
                  onRemoveSlot(i);
                }
              }}
              onMouseDown={(e) => {
                if (e.button === 1 && slot.kind !== 'empty') {
                  e.preventDefault();
                  onRemoveSlot(i);
                }
              }}
              title={slotTitle}
            >
              <span className="gameplay-hotbar-slot-number">{i + 1}</span>

              {slot.kind !== 'empty' && (
                <button
                  type="button"
                  className="gameplay-hotbar-slot-remove"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveSlot(i);
                  }}
                  title="Remove from slot (Right-click or click ×)"
                  aria-label={`Remove slot ${i + 1}`}
                >
                  <XIcon size={11} weight="bold" />
                </button>
              )}

              {slot.kind === 'glyph' ? (
                <img
                  src={slot.glyph.coverAsset || '/sigils/covers/eff-fire.png'}
                  alt={slot.glyph.name}
                  className="gameplay-hotbar-glyph-icon"
                />
              ) : slot.kind === 'draft' ? (
                <>
                  {slot.draft.previewUrl ? (
                    <img
                      src={slot.draft.previewUrl}
                      alt="Draft glyph"
                      className="gameplay-hotbar-glyph-icon is-draft-preview"
                    />
                  ) : (
                    <div style={{ opacity: 0.78, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <PencilSimpleLineIcon size={20} weight="duotone" color="#f59e0b" />
                    </div>
                  )}
                  <span className="gameplay-hotbar-draft-tag">DRAFT</span>
                </>
              ) : (
                <div style={{ opacity: 0.15 }}>
                  <SparkleIcon size={16} weight="duotone" color="#64748b" />
                </div>
              )}
            </div>
          );
        })}

        {/* Add Button Slot: Creates a draft in the leftmost available empty slot */}
        <button
          type="button"
          className={`gameplay-hotbar-add-slot ${isFull ? 'is-full' : ''}`}
          disabled={isFull}
          onClick={onCreateDraftInFirstEmpty}
          title={
            isFull
              ? 'All 9 hotbar slots are occupied — remove a glyph or draft to create a new one'
              : 'Create new glyph draft in leftmost empty slot'
          }
          aria-label={
            isFull
              ? 'All 9 hotbar slots are occupied — remove a glyph or draft to create a new one'
              : 'Create new glyph draft in leftmost empty slot'
          }
        >
          <PlusIcon size={22} weight="bold" />
        </button>
      </div>
    </div>
  );
};
