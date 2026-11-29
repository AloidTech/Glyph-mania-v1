import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  NormalizationConfig,
  DEFAULT_NORMALIZATION,
  SpriteAssetCategory,
  PhenomenonShapePreset,
  SheetExportLayout,
  CATEGORY_PRESETS,
  PHENOMENON_SHAPE_PRESETS,
} from '../sprites/spriteProcessor';

export type ElementTag = 'fire' | 'water' | 'earth' | 'air' | 'neutral';

const DEFAULT_PREFIXES = new Set([
  'alex',
  'item_scroll',
  'general_sprite',
  'fire_sphere',
  'fire_ring_vortex',
  'fire_lance_ray',
  'fire_wall',
  'fire_stationary',
  'water_sphere',
  'water_ring_vortex',
  'water_lance_ray',
  'water_wall',
  'water_stationary',
  'earth_sphere',
  'earth_ring_vortex',
  'earth_lance_ray',
  'earth_wall',
  'earth_stationary',
  'air_sphere',
  'air_ring_vortex',
  'air_lance_ray',
  'air_wall',
  'air_stationary',
  'neutral_sphere',
  'neutral_ring_vortex',
  'neutral_lance_ray',
  'neutral_wall',
  'neutral_stationary',
]);

function computePresetPrefix(
  category: SpriteAssetCategory,
  shape: PhenomenonShapePreset,
  element: ElementTag
): string {
  if (category === 'CHARACTER') return 'alex';
  if (category === 'PHENOMENON') return `${element}_${shape.toLowerCase()}`;
  if (category === 'ITEM') return 'item_scroll';
  return 'general_sprite';
}

export interface SpriteStudioSettingsState {
  // Workflow & Category Settings
  assetCategory: SpriteAssetCategory;
  phenomenonShape: PhenomenonShapePreset;
  assetNamePrefix: string;
  elementTag: ElementTag;
  sheetExportLayout: SheetExportLayout;
  exportGridCols: number;
  previewFps: number;

  // Chroma Key Settings
  chromaHex: string;
  tolerance: number;
  smoothness: number;
  cleanUpEdges: number;

  // Normalization & Sizing Settings
  normConfig: NormalizationConfig;

  // View & Preview Settings
  previewBg: 'checker' | 'dark' | 'dungeon' | 'white';
  showGuides: boolean;
  zoomLevel: number;

  // Actions
  setAssetCategory: (category: SpriteAssetCategory) => void;
  setPhenomenonShape: (shape: PhenomenonShapePreset) => void;
  setAssetNamePrefix: (prefix: string) => void;
  setElementTag: (element: ElementTag) => void;
  setSheetExportLayout: (layout: SheetExportLayout) => void;
  setExportGridCols: (cols: number) => void;
  setPreviewFps: (fps: number) => void;
  applyCategoryPreset: (category: SpriteAssetCategory, shape?: PhenomenonShapePreset) => void;

  setChromaHex: (hex: string) => void;
  setTolerance: (tol: number) => void;
  setSmoothness: (sm: number) => void;
  setCleanUpEdges: (clean: number) => void;
  setNormConfig: (
    configOrUpdater:
      | Partial<NormalizationConfig>
      | ((prev: NormalizationConfig) => Partial<NormalizationConfig>)
  ) => void;
  setPreviewBg: (bg: 'checker' | 'dark' | 'dungeon' | 'white') => void;
  setShowGuides: (show: boolean) => void;
  setZoomLevel: (zoom: number) => void;

  // Presets & Persistence Actions
  resetToDefaults: () => void;
  exportSettingsJson: () => string;
  importSettingsJson: (jsonString: string) => boolean;
}

export const useSpriteStudioSettingsStore = create<SpriteStudioSettingsState>()(
  persist(
    (set, get) => ({
      // Workflow Defaults
      assetCategory: 'CHARACTER',
      phenomenonShape: 'SPHERE',
      assetNamePrefix: 'alex',
      elementTag: 'fire',
      sheetExportLayout: 'HORIZONTAL_STRIP',
      exportGridCols: 5,
      previewFps: 10,

      // Defaults matching canonical Alex sprite requirements
      chromaHex: '#FF00FF',
      tolerance: 55,
      smoothness: 4,
      cleanUpEdges: 2,
      normConfig: { ...DEFAULT_NORMALIZATION },
      previewBg: 'checker',
      showGuides: true,
      zoomLevel: 1,

      setAssetCategory: (assetCategory) => get().applyCategoryPreset(assetCategory, get().phenomenonShape),
      setPhenomenonShape: (phenomenonShape) => get().applyCategoryPreset('PHENOMENON', phenomenonShape),
      setAssetNamePrefix: (assetNamePrefix) => set({ assetNamePrefix }),
      setElementTag: (elementTag) =>
        set((state) => {
          const isDefault = DEFAULT_PREFIXES.has(state.assetNamePrefix);
          const nextPrefix =
            isDefault && state.assetCategory === 'PHENOMENON'
              ? computePresetPrefix('PHENOMENON', state.phenomenonShape, elementTag)
              : state.assetNamePrefix;
          return { elementTag, assetNamePrefix: nextPrefix };
        }),
      setSheetExportLayout: (sheetExportLayout) => set({ sheetExportLayout }),
      setExportGridCols: (exportGridCols) => set({ exportGridCols: Math.max(1, exportGridCols) }),
      setPreviewFps: (previewFps) => set({ previewFps: Math.max(1, Math.min(60, previewFps)) }),

      applyCategoryPreset: (category, shape) =>
        set((state) => {
          const nextShape = shape ?? state.phenomenonShape;
          const preset =
            category === 'PHENOMENON'
              ? PHENOMENON_SHAPE_PRESETS[nextShape]
              : CATEGORY_PRESETS[category];
          const isDefault = DEFAULT_PREFIXES.has(state.assetNamePrefix);
          const nextPrefix = isDefault
            ? computePresetPrefix(category, nextShape, state.elementTag)
            : state.assetNamePrefix;

          return {
            assetCategory: category,
            phenomenonShape: nextShape,
            assetNamePrefix: nextPrefix,
            normConfig: {
              ...state.normConfig,
              ...preset,
            },
          };
        }),

      setChromaHex: (hex) => set({ chromaHex: hex }),
      setTolerance: (tol) => set({ tolerance: tol }),
      setSmoothness: (sm) => set({ smoothness: sm }),
      setCleanUpEdges: (clean) => set({ cleanUpEdges: clean }),
      setNormConfig: (configOrUpdater) =>
        set((state) => {
          const partial =
            typeof configOrUpdater === 'function'
              ? configOrUpdater(state.normConfig)
              : configOrUpdater;
          return { normConfig: { ...state.normConfig, ...partial } };
        }),
      setPreviewBg: (bg) => set({ previewBg: bg }),
      setShowGuides: (show) => set({ showGuides: show }),
      setZoomLevel: (zoom) => set({ zoomLevel: zoom }),

      resetToDefaults: () =>
        set({
          assetCategory: 'CHARACTER',
          phenomenonShape: 'SPHERE',
          assetNamePrefix: 'alex',
          elementTag: 'fire',
          sheetExportLayout: 'HORIZONTAL_STRIP',
          exportGridCols: 5,
          previewFps: 10,
          chromaHex: '#FF00FF',
          tolerance: 55,
          smoothness: 4,
          cleanUpEdges: 2,
          normConfig: { ...DEFAULT_NORMALIZATION },
          previewBg: 'checker',
          showGuides: true,
          zoomLevel: 1,
        }),

      exportSettingsJson: () => {
        const {
          assetCategory,
          phenomenonShape,
          assetNamePrefix,
          elementTag,
          sheetExportLayout,
          exportGridCols,
          previewFps,
          chromaHex,
          tolerance,
          smoothness,
          cleanUpEdges,
          normConfig,
          previewBg,
          showGuides,
          zoomLevel,
        } = get();

        return JSON.stringify(
          {
            assetCategory,
            phenomenonShape,
            assetNamePrefix,
            elementTag,
            sheetExportLayout,
            exportGridCols,
            previewFps,
            chromaHex,
            tolerance,
            smoothness,
            cleanUpEdges,
            normConfig,
            previewBg,
            showGuides,
            zoomLevel,
            savedAt: new Date().toISOString(),
          },
          null,
          2
        );
      },

      importSettingsJson: (jsonString: string) => {
        try {
          const parsed = JSON.parse(jsonString);
          set((state) => ({
            ...state,
            ...(parsed.assetCategory ? { assetCategory: parsed.assetCategory } : {}),
            ...(parsed.phenomenonShape ? { phenomenonShape: parsed.phenomenonShape } : {}),
            ...(parsed.assetNamePrefix ? { assetNamePrefix: parsed.assetNamePrefix } : {}),
            ...(parsed.elementTag ? { elementTag: parsed.elementTag } : {}),
            ...(parsed.sheetExportLayout ? { sheetExportLayout: parsed.sheetExportLayout } : {}),
            ...(typeof parsed.exportGridCols === 'number' ? { exportGridCols: parsed.exportGridCols } : {}),
            ...(typeof parsed.previewFps === 'number' ? { previewFps: parsed.previewFps } : {}),
            ...(parsed.chromaHex ? { chromaHex: parsed.chromaHex } : {}),
            ...(typeof parsed.tolerance === 'number' ? { tolerance: parsed.tolerance } : {}),
            ...(typeof parsed.smoothness === 'number' ? { smoothness: parsed.smoothness } : {}),
            ...(typeof parsed.cleanUpEdges === 'number' ? { cleanUpEdges: parsed.cleanUpEdges } : {}),
            ...(parsed.normConfig ? { normConfig: { ...state.normConfig, ...parsed.normConfig } } : {}),
            ...(parsed.previewBg ? { previewBg: parsed.previewBg } : {}),
            ...(typeof parsed.showGuides === 'boolean' ? { showGuides: parsed.showGuides } : {}),
            ...(typeof parsed.zoomLevel === 'number' ? { zoomLevel: parsed.zoomLevel } : {}),
          }));
          return true;
        } catch (e) {
          console.error('Failed to parse settings JSON:', e);
          return false;
        }
      },
    }),
    {
      name: 'glyph_sprite_studio_settings',
      version: 2,
      merge: (persistedState: unknown, currentState: SpriteStudioSettingsState) => {
        const persisted = (persistedState && typeof persistedState === 'object'
          ? persistedState
          : {}) as Partial<SpriteStudioSettingsState>;
        const safeCategory =
          persisted.assetCategory && persisted.assetCategory in CATEGORY_PRESETS
            ? persisted.assetCategory
            : currentState.assetCategory;
        const safeShape =
          persisted.phenomenonShape && persisted.phenomenonShape in PHENOMENON_SHAPE_PRESETS
            ? persisted.phenomenonShape
            : currentState.phenomenonShape;
        const safePrefix =
          typeof persisted.assetNamePrefix === 'string' && persisted.assetNamePrefix.trim().length > 0
            ? persisted.assetNamePrefix
            : currentState.assetNamePrefix;

        return {
          ...currentState,
          ...persisted,
          assetCategory: safeCategory,
          phenomenonShape: safeShape,
          assetNamePrefix: safePrefix,
          chromaHex:
            typeof persisted.chromaHex === 'string' && persisted.chromaHex.startsWith('#')
              ? persisted.chromaHex
              : currentState.chromaHex,
          normConfig: {
            ...currentState.normConfig,
            ...(persisted.normConfig && typeof persisted.normConfig === 'object' ? persisted.normConfig : {}),
          },
        };
      },
    }
  )
);
