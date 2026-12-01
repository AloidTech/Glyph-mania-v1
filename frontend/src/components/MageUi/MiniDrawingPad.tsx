/**
 * @file MiniDrawingPad.tsx
 * @description Mage UI mini drawing pad powered by Atrament via the unified DrawingCanvas.
 *
 * The pad is a *view* over whatever occupies the active hotbar slot. Its behaviour is
 * driven by the `phase` prop (see `MiniPadPhase`):
 *   - `empty`   — active slot is empty: input is blocked and a "New draft" prompt is shown.
 *   - `loading` — the pad is clearing and replaying the slot's strokes: input is blocked.
 *   - `drawing` — the pad is live; edits belong to `phase.slotIndex`.
 *
 * Loaded strokes are uniformly scaled + centred so the glyph sits inside the
 * guide circle with consistent padding, regardless of the canvas they were drawn on.
 */

import React, { useRef, useCallback, useImperativeHandle, forwardRef, useState, useEffect } from 'react';
import {
  ScrollIcon,
  Sparkle as SparkleIcon,
  CircleNotch as SpinnerIcon,
  CaretRightIcon,
  PlusIcon,
  PencilSimpleLineIcon,
} from '@phosphor-icons/react';
import type { StrokeData } from 'atrament';
import { DrawingCanvas, DrawingCanvasRef, Tooltip } from '../DrawingCanvas';
import { GlyphDiagnosticsOverlay } from '../DrawingPad/GlyphDiagnosticsOverlay';
import type { CanvasSigilError } from '../../lib/glyph_helpers/glyph_solidity';
import { useMiniPadDraftStore } from '../../lib/stores/minipad_draft_store';
import {
  useGameStore,
  DEFAULT_KEYBINDS,
  formatKeybindDisplay,
  matchesKeybind,
} from '../../lib/stores/store';
import { fitStrokesToBox } from '../../lib/glyph_helpers/glyph_canvas_loader';
import { removeImageBackground, BackgroundRemovalOptions } from '../../lib/admin_utils/background_remover';
import type { MiniPadPhase } from '../../types/hotbar_types';
import toast from 'react-hot-toast';

// ===== Layout constants (shared by the guide overlay and stroke fitting) =====

/** Guide SVG is a 500-unit viewBox whose dashed ring has r=220 → ring diameter is 88% of the guide box. */
const GUIDE_RING_RATIO = 440 / 500;
/** Fitted glyphs fill this fraction of the guide ring diameter (leaves breathing room inside the ring). */
const GLYPH_FILL_RATIO = 0.94;
/** Minimum time the loading state is visible so slot switches read as a deliberate transition. */
const MIN_LOADING_MS = 140;
/** Fewer ink pixels than this (after erasing) counts as an "empty" drawing. */
const NEGLIGIBLE_INK_PIXELS = 450;
/** A draft whose ink strokes contain fewer points than this is treated as a stray mark. */
const NEGLIGIBLE_POINT_COUNT = 8;

export const computeGuideSize = (width: number, height: number) =>
  Math.round(Math.min(height * 0.76, width * 0.8, height * 0.8));

/** Cheap, canvas-free heuristic: are there (almost) no ink points? */
export const strokesLookNegligible = (strokes: StrokeData[]): boolean => {
  let points = 0;
  for (const s of strokes) {
    if (s.mode === 'erase') continue;
    points += s.segments?.length ?? 0;
    if (points >= NEGLIGIBLE_POINT_COUNT) return false;
  }
  return true;
};

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export interface MiniDrawingPadProps {
  phase: MiniPadPhase;
  /** True when the active slot has unsaved edits (shown in the status badge). */
  isDirty?: boolean;
  onCreateDraft?: () => void;
  className?: string;
  width?: number;
  height?: number;
  onStrokesChange?: (strokes: StrokeData[]) => void;
  onCastRune?: (canvas: HTMLCanvasElement, strokes: StrokeData[], trimmedSnapshot?: string) => void;
  isProcessing?: boolean;
  errors?: CanvasSigilError[];
  dismissedErrors?: Record<string, boolean>;
  onDismissError?: (errorKey: string) => void;
  sessionId?: string | number;
}

export interface MiniDrawingPadRef {
  getCanvasElement: () => HTMLCanvasElement | null;
  getSnapshot: (options?: BackgroundRemovalOptions) => Promise<string | null>;
  getStrokes: () => StrokeData[];
  isEmpty: () => boolean;
  /** True when the pad has no meaningful ink (no strokes, a stray dot, or everything erased). */
  isNegligible: () => boolean;
  clear: () => void;
  undo: () => void;
  redo: () => void;
  /** Clears the pad, then replays `strokes` fitted + centred inside the guide ring. */
  loadGlyphStrokes: (strokes: StrokeData[]) => Promise<void>;
  openScroll: () => void;
  closeScroll: () => void;
}

export const MiniDrawingPad = forwardRef<MiniDrawingPadRef, MiniDrawingPadProps>(
  (
    {
      phase,
      isDirty = false,
      onCreateDraft,
      className = '',
      width = 420,
      height = 420,
      onStrokesChange,
      onCastRune,
      isProcessing = false,
      errors = [],
      dismissedErrors,
      onDismissError,
      sessionId = 'mini-diag',
    },
    ref
  ) => {
    const drawingCanvasRef = useRef<DrawingCanvasRef>(null);
    const isClosed = useMiniPadDraftStore((state) => state.isClosed);
    const setIsClosed = useMiniPadDraftStore((state) => state.setIsClosed);
    const toggleMiniPadKey = useGameStore(
      (state) => state.settings.keybinds?.toggleMiniPad ?? DEFAULT_KEYBINDS.toggleMiniPad
    );
    const isSettingsModalOpen = useGameStore((state) => state.isSettingsModalOpen);

    // Global keybind to open / close the Mini Drawing Pad
    useEffect(() => {
      if (isSettingsModalOpen) return;

      const handleToggleKey = (e: KeyboardEvent) => {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const activeEl = document.activeElement;
        if (
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            (activeEl as HTMLElement).isContentEditable)
        ) {
          return;
        }
        if (matchesKeybind(e, toggleMiniPadKey)) {
          e.preventDefault();
          setIsClosed(!useMiniPadDraftStore.getState().isClosed);
        }
      };

      window.addEventListener('keydown', handleToggleKey);
      return () => window.removeEventListener('keydown', handleToggleKey);
    }, [toggleMiniPadKey, isSettingsModalOpen, setIsClosed]);

    const [hasStrokes, setHasStrokes] = useState(false);
    const [localDismissed, setLocalDismissed] = useState<Record<string, boolean>>({});
    const loadSeqRef = useRef(0);
    const activeDismissed = dismissedErrors ?? localDismissed;
    const handleDismiss = onDismissError ?? ((key: string) => setLocalDismissed((prev) => ({ ...prev, [key]: true })));

    const guideSize = computeGuideSize(width, height);
    const isInteractive = phase.status === 'drawing';

    // DrawingCanvas captures its onStrokesChange inside the Atrament init effect, so route
    // through a ref to always reach the latest parent callback.
    const onStrokesChangeRef = useRef(onStrokesChange);
    useEffect(() => {
      onStrokesChangeRef.current = onStrokesChange;
    }, [onStrokesChange]);

    const handleStrokesChange = useCallback((strokes: StrokeData[]) => {
      setHasStrokes(strokes.length > 0);
      onStrokesChangeRef.current?.(strokes);
    }, []);

    const getSnapshot = useCallback(async (options?: BackgroundRemovalOptions): Promise<string | null> => {
      const canvas = drawingCanvasRef.current?.getCanvasElement();
      if (!canvas || drawingCanvasRef.current?.isEmpty()) return null;
      let snapshot = canvas.toDataURL('image/png');
      try {
        snapshot = await removeImageBackground(snapshot, {
          autoTrim: true,
          removeHalo: false,
          contiguousOnly: false,
          tolerance: 0,
          ...options,
        });
      } catch (err) {
        console.warn('[MiniDrawingPad] Failed to trim preview canvas snapshot:', err);
      }
      return snapshot;
    }, []);

    const countInkPixels = useCallback((): number => {
      const canvas = drawingCanvasRef.current?.getCanvasElement();
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx || canvas.width === 0 || canvas.height === 0) return 0;
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const STEP = 2; // sample every 2nd pixel on both axes → each hit represents 4 pixels
      let hits = 0;
      for (let y = 0; y < canvas.height; y += STEP) {
        for (let x = 0; x < canvas.width; x += STEP) {
          if (data[(y * canvas.width + x) * 4 + 3] > 40) hits++;
        }
      }
      return hits * STEP * STEP;
    }, []);

    const isNegligible = useCallback((): boolean => {
      const strokes = drawingCanvasRef.current?.getStrokes() ?? [];
      if (strokesLookNegligible(strokes)) return true;
      // Strokes exist, but they may have been erased away — check the actual pixels.
      return countInkPixels() < NEGLIGIBLE_INK_PIXELS;
    }, [countInkPixels]);

    const clear = useCallback(() => {
      loadSeqRef.current++;
      drawingCanvasRef.current?.clear();
      setHasStrokes(false);
    }, []);

    const loadGlyphStrokes = useCallback(
      async (strokes: StrokeData[]) => {
        const canvas = drawingCanvasRef.current;
        if (!canvas) return;
        const seq = ++loadSeqRef.current;
        canvas.clear();
        setHasStrokes(false);

        // Give the loading overlay a chance to paint before replaying (replay is synchronous).
        await Promise.all([nextFrame(), delay(strokes.length > 0 ? MIN_LOADING_MS : 0)]);
        if (loadSeqRef.current !== seq || !strokes.length) return;

        const fitted = fitStrokesToBox(strokes, {
          centerX: width / 2,
          centerY: height / 2,
          targetSize: guideSize * GUIDE_RING_RATIO * GLYPH_FILL_RATIO,
        });
        // autoCenter=false: fitting already centred the glyph on the guide
        drawingCanvasRef.current?.loadStrokes(fitted, false);
        setHasStrokes(true);
      },
      [width, height, guideSize]
    );

    useImperativeHandle(
      ref,
      () => ({
        getCanvasElement: () => drawingCanvasRef.current?.getCanvasElement() ?? null,
        getSnapshot,
        getStrokes: () => drawingCanvasRef.current?.getStrokes() ?? [],
        isEmpty: () => drawingCanvasRef.current?.isEmpty() ?? true,
        isNegligible,
        clear,
        undo: () => drawingCanvasRef.current?.undo(),
        redo: () => drawingCanvasRef.current?.redo(),
        loadGlyphStrokes,
        openScroll: () => setIsClosed(false),
        closeScroll: () => setIsClosed(true),
      }),
      [getSnapshot, isNegligible, clear, loadGlyphStrokes, setIsClosed]
    );

    const handleTriggerCast = async () => {
      const canvas = drawingCanvasRef.current?.getCanvasElement();
      const strokes = drawingCanvasRef.current?.getStrokes() ?? [];
      if (canvas && onCastRune) {
        const trimmedSnapshot = await getSnapshot();
        if (!trimmedSnapshot) return toast.error('No Glyph Snapshot!');
        onCastRune(canvas, strokes, trimmedSnapshot);
      }
    };

    const canCast = isInteractive && hasStrokes && !isProcessing;

    const badge = (() => {
      if (phase.status === 'empty') return null;
      const slotNo = phase.slotIndex + 1;
      if (phase.source === 'draft') return { text: `Draft · Slot ${slotNo}${isDirty ? ' •' : ''}`, tone: 'draft' };
      return { text: `${isDirty ? 'Editing glyph' : 'Glyph'} · Slot ${slotNo}${isDirty ? ' •' : ''}`, tone: isDirty ? 'draft' : 'glyph' };
    })();

    return (
      <div
        className={`mini-scrollpad-container ${className} ${isClosed ? 'is-closed' : ''}`}
        data-pad-status={phase.status}
        style={{
          '--scroll-w': `${width}px`,
          '--scroll-h': `${height + 60}px`,
          '--canvas-w': `${width}px`,
          '--canvas-h': `${height}px`,
        } as React.CSSProperties}
      >
        {/* Open Scroll Icon Button: Only element shown when scroll is rolled up and slid away */}
        <button
          type="button"
          className={`gameplay-scroll-open-icon-btn ${isClosed ? 'is-visible' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setIsClosed(false);
          }}
          title={`Open Arcane Drawing Pad (${formatKeybindDisplay(toggleMiniPadKey)})`}
          aria-label={`Open drawing pad (${formatKeybindDisplay(toggleMiniPadKey)})`}
        >
          <ScrollIcon size={24} weight="bold" />
        </button>

        <div
          className={`gameplay-scroll-frame ${isClosed ? 'is-closed' : ''}`}
          onClick={() => {
            if (isClosed) setIsClosed(false);
          }}
          role={isClosed ? 'button' : undefined}
          tabIndex={isClosed ? 0 : undefined}
          title={isClosed ? `Click to unroll scroll (${formatKeybindDisplay(toggleMiniPadKey)})` : undefined}
        >
          <div className="gameplay-scroll-roller-top" />

          {/* Parchment Canvas Area: Canvas stays mounted so closing/opening never clears strokes */}
          <div className="gameplay-scroll-parchment-body">
            <DrawingCanvas
              ref={drawingCanvasRef}
              width={width}
              height={height}
              showToolbar={true}
              toolbarPosition="left"
              toolbarOrientation="vertical"
              showGuide={true}
              guideColor="rgba(145, 95, 30, 0.48)"
              guideSize={guideSize}
              brushColor="#221a14"
              backgroundColor="transparent"
              backgroundImage="/assets/parchment.png"
              fixedBrushSize={true}
              defaultBrushSize={4}
              smoothing={0.88}
              adaptiveStroke={true}
              shortcutsEnabled={!isClosed && !isSettingsModalOpen}
              toolbarExtraContent={
                <>
                  <Tooltip name="Create Glyph">
                    <button
                      type="button"
                      className="tool-bar-item btn-cast-spell"
                      disabled={!canCast}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleTriggerCast();
                      }}
                      aria-label="Create Glyph"
                      style={{
                        background: canCast ? 'rgba(0, 136, 255, 0.2)' : 'transparent',
                        color: canCast ? '#00e5ff' : '#666',
                        borderColor: canCast ? '#00e5ff' : 'transparent',
                        cursor: canCast ? 'pointer' : 'not-allowed',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isProcessing ? <SpinnerIcon size={18} className="spin" /> : <SparkleIcon size={18} weight="fill" />}
                    </button>
                  </Tooltip>
                  <Tooltip name="Close Pad" keybind={formatKeybindDisplay(toggleMiniPadKey, true)}>
                    <button
                      type="button"
                      className="tool-bar-item btn-toggle-scroll"
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsClosed(true);
                      }}
                      aria-label={`Close Pad (${formatKeybindDisplay(toggleMiniPadKey)})`}
                    >
                      <CaretRightIcon size={18} weight="bold" />
                    </button>
                  </Tooltip>
                </>
              }
              onStrokesChange={handleStrokesChange}
            />

            {badge && (
              <div className={`minipad-status-badge tone-${badge.tone}`} aria-live="polite">
                {badge.text}
              </div>
            )}

            {/* Phase overlays: block input while empty/loading (toolbar stays above at z-index 25) */}
            {phase.status === 'loading' && (
              <div className="minipad-phase-overlay is-loading" role="status" aria-label="Loading glyph">
                <SpinnerIcon size={30} className="spin" />
                <span>Unrolling glyph…</span>
              </div>
            )}

            {phase.status === 'empty' && (
              <div className="minipad-phase-overlay is-empty">
                <PencilSimpleLineIcon size={30} weight="duotone" />
                <span className="minipad-phase-title">Slot {phase.slotIndex + 1} is empty</span>
                {onCreateDraft && (
                  <button
                    type="button"
                    className="minipad-new-draft-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateDraft();
                    }}
                  >
                    <PlusIcon size={14} weight="bold" /> New draft
                  </button>
                )}
                <span className="minipad-phase-hint">or press + on the hotbar</span>
              </div>
            )}
          </div>

          <div className="gameplay-scroll-roller-bottom" />

          {/* Elevated Diagnostics Layer: sibling above parchment body (z:2) and both wooden scroll handles (z:3) */}
          {!isClosed && isInteractive && errors && errors.length > 0 && (
            <div className="minipad-diagnostics-layer">
              <GlyphDiagnosticsOverlay
                errors={errors}
                canvasElement={drawingCanvasRef.current?.getCanvasElement()}
                canvasWidth={width}
                canvasHeight={height}
                dismissedErrors={activeDismissed}
                onDismissError={handleDismiss}
                sessionId={sessionId}
                constrainRightViewport={true}
              />
            </div>
          )}
        </div>
      </div>
    );
  }
);

MiniDrawingPad.displayName = 'MiniDrawingPad';
