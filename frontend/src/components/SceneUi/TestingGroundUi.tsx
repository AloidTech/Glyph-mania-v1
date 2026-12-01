/**
 * @file TestingGroundUi.tsx
 * @description React UI Overlay for the Glyph Testing Ground.
 * Coordinates the 9-slot GlyphHotbar and MiniDrawingPad lifecycle:
 * - Opening drafts in the leftmost empty slot via "+"
 * - Saving edits when switching slots & auto-pruning empty/nearly-empty drafts
 * - Loading and fitting glyph/draft strokes centered inside the pad guide
 * - Recognizing cast runes directly into the active hotbar slot
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  HouseIcon,
  ArrowLeftIcon,
  GearSixIcon,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import type { StrokeData } from 'atrament';
import { useGameStore } from '../../lib/stores/store';
import { SettingsModal } from '../SettingsModal';
import { useAdminSigilsStore } from '../../lib/stores/admin_sigils_store';
import { useElementsStore } from '../../lib/stores/elements_store';
import { useEffectsStore } from '../../lib/stores/effects_store';
import {
  useHotbarStore,
  findFirstEmptySlot,
} from '../../lib/stores/hotbar_store';
import { GlyphHotbar } from '../MageUi/GlyphHotbar';
import {
  MiniDrawingPad,
  strokesLookNegligible,
  type MiniDrawingPadRef,
} from '../MageUi/MiniDrawingPad';
import type { Element, WorkshopGlyph } from '../../types/glyph_types';
import type { MiniPadPhase } from '../../types/hotbar_types';
import { defaultResolveSigilId, buildCompositionFromAnalysis } from '../../lib/glyph_helpers/glyph_solidity';
import { resolveGlyphForm } from '../../game/engine/glyph_activation';
import { getSigilElement } from '../../lib/glyph_helpers/sigils';
import { resolveStrokesForGlyph } from '../../lib/glyph_helpers/glyph_canvas_loader';
import { useGlyphDiagnostics } from '../../lib/hooks/useGlyphDiagnostics';
import { removeImageBackground } from '../../lib/admin_utils/background_remover';
import '../../styles/gameplayScene.css';

const MINI_PAD_WIDTH = 420;
const MINI_PAD_HEIGHT = 300;

export const TestingGroundUi: React.FC = () => {
  const setScreen = useGameStore((state) => state.setScreen);
  const resetGameSession = useGameStore((state) => state.resetGameSession);
  const isSettingsModalOpen = useGameStore((state) => state.isSettingsModalOpen);
  const setSettingsModalOpen = useGameStore((state) => state.setSettingsModalOpen);

  const sigils = useAdminSigilsStore((state) => state.sigils);
  const loadRemoteSigils = useAdminSigilsStore((state) => state.loadRemoteSigils);

  const slots = useHotbarStore((state) => state.slots);
  const activeIndex = useHotbarStore((state) => state.activeIndex);
  const setActiveIndex = useHotbarStore((state) => state.setActiveIndex);
  const placeDraft = useHotbarStore((state) => state.placeDraft);
  const updateDraft = useHotbarStore((state) => state.updateDraft);
  const setGlyph = useHotbarStore((state) => state.setGlyph);
  const setSlot = useHotbarStore((state) => state.setSlot);
  const clearSlot = useHotbarStore((state) => state.clearSlot);
  const ingestGlyphs = useHotbarStore((state) => state.ingestGlyphs);

  const miniPadRef = useRef<MiniDrawingPadRef>(null);
  const loadTokenRef = useRef(0);
  const isLoadingPadRef = useRef(false);

  const [phase, setPhase] = useState<MiniPadPhase>(() => {
    const initialSlot = useHotbarStore.getState().slots[useHotbarStore.getState().activeIndex];
    if (!initialSlot || initialSlot.kind === 'empty') {
      return { status: 'empty', slotIndex: useHotbarStore.getState().activeIndex };
    }
    return {
      status: 'loading',
      slotIndex: useHotbarStore.getState().activeIndex,
      source: initialSlot.kind,
    };
  });
  const phaseRef = useRef<MiniPadPhase>(phase);
  const updatePhase = useCallback((next: MiniPadPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const [isDirty, setIsDirty] = useState<boolean>(false);
  const isDirtyRef = useRef<boolean>(false);
  const setDirtyFlag = useCallback((dirty: boolean) => {
    isDirtyRef.current = dirty;
    setIsDirty(dirty);
  }, []);

  useEffect(() => {
    loadRemoteSigils().catch((err) => {
      console.error('Failed to load remote sigils on Testing Ground mount:', err);
      toast.error('Failed to load sigil catalog from database.');
    });
    useElementsStore.getState().loadElements().catch((err) => {
      console.error('Failed to load elements on Testing Ground mount:', err);
      toast.error('Failed to load element & effect data from database.');
    });
    useEffectsStore.getState().loadEffects().catch((err) => {
      console.error('Failed to load master effects on Testing Ground mount:', err);
      toast.error('Failed to load master effects from database.');
    });
  }, [loadRemoteSigils]);

  const resolveSigilId = useCallback(
    (label?: string | null) => defaultResolveSigilId(label, sigils),
    [sigils]
  );

  const [isProcessingRune, setIsProcessingRune] = useState<boolean>(false);
  const {
    canvasSigilErrors,
    dismissedErrors,
    dismissError,
    sessionId: diagSessionId,
    analyzeCanvas,
    clearDiagnostics,
  } = useGlyphDiagnostics();

  const loadSlotIntoPad = useCallback(
    async (targetIndex: number) => {
      clearDiagnostics();
      const slot = useHotbarStore.getState().slots[targetIndex];
      const token = ++loadTokenRef.current;

      if (!slot || slot.kind === 'empty') {
        isLoadingPadRef.current = true;
        miniPadRef.current?.clear();
        isLoadingPadRef.current = false;
        setDirtyFlag(false);
        updatePhase({ status: 'empty', slotIndex: targetIndex });
        window.dispatchEvent(
          new CustomEvent('glyph-hotbar-select', {
            detail: { index: targetIndex, glyph: null },
          })
        );
        return;
      }

      if (slot.kind === 'draft') {
        updatePhase({ status: 'loading', slotIndex: targetIndex, source: 'draft' });
        setDirtyFlag(false);
        window.dispatchEvent(
          new CustomEvent('glyph-hotbar-select', {
            detail: { index: targetIndex, glyph: null },
          })
        );
        isLoadingPadRef.current = true;
        try {
          await miniPadRef.current?.loadGlyphStrokes(slot.draft.strokes ?? []);
        } finally {
          if (loadTokenRef.current === token) {
            isLoadingPadRef.current = false;
          }
        }
        if (loadTokenRef.current === token) {
          updatePhase({ status: 'drawing', slotIndex: targetIndex, source: 'draft' });
        }
        return;
      }

      // slot.kind === 'glyph'
      updatePhase({ status: 'loading', slotIndex: targetIndex, source: 'glyph' });
      setDirtyFlag(false);
      window.dispatchEvent(
        new CustomEvent('glyph-hotbar-select', {
          detail: { index: targetIndex, glyph: slot.glyph },
        })
      );

      const strokes = await resolveStrokesForGlyph(slot.glyph, MINI_PAD_WIDTH, MINI_PAD_HEIGHT);
      if (loadTokenRef.current !== token) return;

      isLoadingPadRef.current = true;
      try {
        await miniPadRef.current?.loadGlyphStrokes(strokes);
      } finally {
        if (loadTokenRef.current === token) {
          isLoadingPadRef.current = false;
        }
      }
      if (loadTokenRef.current === token) {
        updatePhase({ status: 'drawing', slotIndex: targetIndex, source: 'glyph' });
      }
    },
    [clearDiagnostics, setDirtyFlag, updatePhase]
  );

  // Ingest glyphs passed from Workshop (if any) once on mount, then load the active slot
  useEffect(() => {
    const incoming = useGameStore.getState().selectedTestingGlyphs;
    if (Array.isArray(incoming) && incoming.length > 0) {
      ingestGlyphs(incoming);
    }
    const initialIndex = useHotbarStore.getState().activeIndex;
    void loadSlotIntoPad(initialIndex);

    return () => {
      // Auto-prune an empty/untouched draft if user exits Testing Ground directly
      const idx = useHotbarStore.getState().activeIndex;
      const slot = useHotbarStore.getState().slots[idx];
      if (slot?.kind === 'draft' && strokesLookNegligible(slot.draft.strokes)) {
        useHotbarStore.getState().clearSlot(idx);
      }
    };
  }, [ingestGlyphs, loadSlotIntoPad]);

  const commitCurrentSlotBeforeExit = useCallback(
    async (fromIndex: number) => {
      const currentSlot = useHotbarStore.getState().slots[fromIndex];
      const pad = miniPadRef.current;
      const currentPhase = phaseRef.current;

      if (!currentSlot || currentSlot.kind === 'empty') return;

      if (!pad || currentPhase.status !== 'drawing' || currentPhase.slotIndex !== fromIndex) {
        if (currentSlot.kind === 'draft' && strokesLookNegligible(currentSlot.draft.strokes)) {
          clearSlot(fromIndex);
        }
        return;
      }

      const currentStrokes = pad.getStrokes();
      const negligible = pad.isNegligible();

      if (currentSlot.kind === 'draft') {
        if (negligible) {
          clearSlot(fromIndex);
        } else if (isDirtyRef.current || !currentSlot.draft.previewUrl) {
          const previewUrl = (await pad.getSnapshot()) ?? currentSlot.draft.previewUrl;
          updateDraft(fromIndex, { strokes: currentStrokes, previewUrl });
        }
        return;
      }

      // currentSlot.kind === 'glyph'
      if (isDirtyRef.current) {
        if (negligible) {
          clearSlot(fromIndex);
        } else {
          const previewUrl = (await pad.getSnapshot()) ?? currentSlot.glyph.coverAsset;
          setGlyph(fromIndex, {
            ...currentSlot.glyph,
            coverAsset: previewUrl,
            composition: {
              ...currentSlot.glyph.composition,
              strokes: currentStrokes,
            },
          });
        }
      }
    },
    [clearSlot, updateDraft, setGlyph]
  );

  const handleSelectSlot = useCallback(
    async (nextIndex: number) => {
      const currentIndex = useHotbarStore.getState().activeIndex;
      if (nextIndex === currentIndex && phaseRef.current.slotIndex === nextIndex && phaseRef.current.status !== 'loading') {
        return;
      }
      await commitCurrentSlotBeforeExit(currentIndex);
      setActiveIndex(nextIndex);
      await loadSlotIntoPad(nextIndex);
    },
    [commitCurrentSlotBeforeExit, setActiveIndex, loadSlotIntoPad]
  );

  const handleCreateDraftInFirstEmpty = useCallback(async () => {
    const currentIndex = useHotbarStore.getState().activeIndex;
    await commitCurrentSlotBeforeExit(currentIndex);

    const targetIndex = findFirstEmptySlot(useHotbarStore.getState().slots);
    if (targetIndex === null) {
      toast.error('Hotbar is full! Remove a glyph to create a new draft.');
      return;
    }

    placeDraft(targetIndex);
    setActiveIndex(targetIndex);
    miniPadRef.current?.openScroll();
    await loadSlotIntoPad(targetIndex);
  }, [commitCurrentSlotBeforeExit, placeDraft, setActiveIndex, loadSlotIntoPad]);

  const handleRemoveSlot = useCallback(
    async (targetIndex: number) => {
      const slot = useHotbarStore.getState().slots[targetIndex];
      if (!slot || slot.kind === 'empty') return;

      const removed = clearSlot(targetIndex);
      const isRemovingActive = targetIndex === useHotbarStore.getState().activeIndex;
      if (isRemovingActive) {
        setDirtyFlag(false);
        await loadSlotIntoPad(targetIndex);
      }

      const label = removed.kind === 'glyph' ? `Removed ${removed.glyph.name}` : 'Draft discarded';
      toast(
        (t) => (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span>{label}</span>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t.id);
                const latestSlots = useHotbarStore.getState().slots;
                const restoreIndex =
                  latestSlots[targetIndex]?.kind === 'empty'
                    ? targetIndex
                    : findFirstEmptySlot(latestSlots);
                if (restoreIndex === null) {
                  toast.error('No empty slot available to undo.');
                  return;
                }
                setSlot(restoreIndex, removed);
                if (restoreIndex === useHotbarStore.getState().activeIndex) {
                  void loadSlotIntoPad(restoreIndex);
                }
              }}
              style={{
                background: 'rgba(245, 158, 11, 0.2)',
                color: '#fbbf24',
                border: '1px solid rgba(245, 158, 11, 0.5)',
                borderRadius: 4,
                padding: '2px 8px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Undo
            </button>
          </div>
        ),
        { duration: 3500 }
      );
    },
    [clearSlot, setDirtyFlag, loadSlotIntoPad, setSlot]
  );

  const handleStrokesChange = useCallback(
    (strokes: StrokeData[]) => {
      if (isLoadingPadRef.current || phaseRef.current.status !== 'drawing') return;
      if (strokes.length === 0) {
        clearDiagnostics();
      }
      setDirtyFlag(true);
      const currentIndex = useHotbarStore.getState().activeIndex;
      const currentSlot = useHotbarStore.getState().slots[currentIndex];
      if (currentSlot?.kind === 'draft') {
        updateDraft(currentIndex, { strokes });
      }
    },
    [clearDiagnostics, setDirtyFlag, updateDraft]
  );

  // Track and recognize runes drawn on MiniDrawingPad, validating solidity and saving to active slot
  const handleCastRune = useCallback(
    async (canvas: HTMLCanvasElement, strokes: StrokeData[], trimmedSnapshot?: string) => {
      if (!canvas || strokes.length === 0) {
        toast.error('Draw a glyph on the scroll first.', { icon: '📜' });
        return;
      }

      setIsProcessingRune(true);
      try {
        // 1. Run spatial and neural recognition & solidity validation via decoupled hook
        const { analysis: result, solidity } = await analyzeCanvas(canvas, sigils, resolveSigilId);

        // 2. Error Popups / Diagnostics Logic
        if (!solidity.isSolid) {
          if (result.rawCrops.length === 0) {
            toast.error('No distinct symbols detected on scrollpad.', { icon: '❓' });
          } else if (solidity.reasons.length > 0) {
            toast.error(`Glyph not solid: ${solidity.reasons[0]}`, {
              duration: 4000,
              icon: '⚠️',
            });
          } else {
            toast.error('Unrecognized or incomplete glyph formation.', { icon: '⚠️' });
          }
          return;
        }

        clearDiagnostics();

        // 3. Success: Identify effector element and construct dynamic glyph spell
        const effLabel = (result.semanticCrops?.effector?.recognition?.label || '').toLowerCase();
        const effectorSigilId = result.semanticCrops?.effector?.recognition?.sigilId;
        const sigilElement = getSigilElement(effectorSigilId, sigils);
        let detectedElement: Element = sigilElement || 'fire';
        if (!sigilElement) {
          if (effLabel.includes('water')) {
            detectedElement = 'water';
          } else if (effLabel.includes('earth')) {
            detectedElement = 'earth';
          } else if (effLabel.includes('air')) {
            detectedElement = 'air';
          }
        }
        const composition = {
          ...buildCompositionFromAnalysis(result, resolveSigilId, detectedElement),
          strokes,
        };
        const resolvedForm = resolveGlyphForm({ element: detectedElement, composition } as any);
        const elementDisplay = detectedElement.charAt(0).toUpperCase() + detectedElement.slice(1);
        const formDisplayMap: Record<string, string> = {
          condense: 'Sphere',
          whirl: 'Vortex',
          dash: 'Spear',
          compress: 'Wall',
        };
        const formDisplay = formDisplayMap[resolvedForm.formType ?? 'condense'] ?? 'Sphere';
        const spellName = `${elementDisplay} ${formDisplay}`;

        toast.success(`Created ${spellName}!`, { icon: '✨' });

        // Use trimmed background-removed snapshot from MiniDrawingPad, or compute fallback
        let previewUrl = trimmedSnapshot;
        if (!previewUrl) {
          previewUrl = canvas.toDataURL('image/png');
          try {
            previewUrl = await removeImageBackground(previewUrl, {
              autoTrim: true,
              removeHalo: false,
              contiguousOnly: false,
              tolerance: 0,
            });
          } catch (err) {
            console.warn('Failed to trim preview canvas in TestingGroundUi', err);
          }
        }

        const slotIndex = useHotbarStore.getState().activeIndex;
        const currentSlot = useHotbarStore.getState().slots[slotIndex];
        const preservedId =
          currentSlot?.kind === 'glyph'
            ? currentSlot.glyph.id
            : currentSlot?.kind === 'draft'
            ? currentSlot.draft.sourceGlyph?.id
            : undefined;

        const drawnGlyph: WorkshopGlyph = {
          id: preservedId ?? `drawn-${Date.now()}`,
          name: spellName,
          description: 'Dynamically cast from the Mage scrollpad',
          element: detectedElement,
          tier: 1,
          author: 'Player',
          isPublic: false,
          createdAt: currentSlot?.kind === 'glyph' ? currentSlot.glyph.createdAt ?? 'Now' : 'Now',
          confidenceScore: 0.92,
          coverAsset: previewUrl,
          composition,
        };

        // Store directly into the active hotbar slot (draft -> completed glyph or update in-place)
        setGlyph(slotIndex, drawnGlyph);
        setDirtyFlag(false);
        updatePhase({ status: 'drawing', slotIndex, source: 'glyph' });

        // Close the mini drawing pad automatically when creating the glyph
        miniPadRef.current?.closeScroll();

        window.dispatchEvent(
          new CustomEvent('glyph-hotbar-select', {
            detail: { index: slotIndex, glyph: drawnGlyph },
          })
        );
      } catch (err: any) {
        console.error('Glyph recognition error in Testing Ground:', err);
        toast.error('Recognition error: ' + (err.message || 'Symbol error'));
      } finally {
        setIsProcessingRune(false);
      }
    },
    [sigils, resolveSigilId, analyzeCanvas, clearDiagnostics, setGlyph, setDirtyFlag, updatePhase]
  );

  return (
    <div className="game-scene-overlay">
      {/* Top Header */}
      <header className="game-header interactive-ui">
        <div className="game-header-brand">
          <div className="game-header-titles">
            <h2 className="game-header-title">TESTING GROUNDS</h2>
            <span className="game-header-subtitle">Live Spellcasting &amp; Target Practice</span>
          </div>
        </div>

        {/* Navigation & Settings Buttons */}
        <div className="game-header-actions">
          <button
            onClick={() => setScreen('IN_GAME')}
            className="header-action-btn"
            title="Return to Workshop"
            aria-label="Return to Workshop"
          >
            <ArrowLeftIcon size={17} weight="bold" />
            <span className="header-btn-label">Workshop</span>
          </button>
          <button
            onClick={() => setSettingsModalOpen(true)}
            className="header-action-btn"
            title="Settings & Keybinds"
            aria-label="Open Settings"
          >
            <GearSixIcon size={17} weight="bold" />
            <span className="header-btn-label">Settings</span>
          </button>
          <button
            onClick={resetGameSession}
            className="header-action-btn"
            title="Return to Main Sanctuary"
            aria-label="Return to Main Sanctuary"
          >
            <HouseIcon size={17} weight="bold" />
          </button>
        </div>
      </header>

      {isSettingsModalOpen && (
        <SettingsModal onClose={() => setSettingsModalOpen(false)} />
      )}

      {/* Mini Drawing Pad at Right-Hand Side */}
      <MiniDrawingPad
        ref={miniPadRef}
        width={MINI_PAD_WIDTH}
        height={MINI_PAD_HEIGHT}
        phase={phase}
        isDirty={isDirty}
        onCreateDraft={handleCreateDraftInFirstEmpty}
        onCastRune={handleCastRune}
        isProcessing={isProcessingRune}
        errors={canvasSigilErrors}
        dismissedErrors={dismissedErrors}
        onDismissError={dismissError}
        sessionId={diagSessionId}
        onStrokesChange={handleStrokesChange}
      />

      {/* Bottom Glyph Inventory Hotbar Selector */}
      <GlyphHotbar
        slots={slots}
        activeIndex={activeIndex}
        onSelectSlot={handleSelectSlot}
        onCreateDraftInFirstEmpty={handleCreateDraftInFirstEmpty}
        onRemoveSlot={handleRemoveSlot}
      />
    </div>
  );
};

export default TestingGroundUi;
