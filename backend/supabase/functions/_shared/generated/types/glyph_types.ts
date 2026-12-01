// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared

// ===== Literal Types =====

export type Element = 'fire' | 'water' | 'earth' | 'air';
export type FormType = 'dash' | 'whirl' | 'condense' | 'compress';
export type PhenomenonShapeType = 'SPHERE' | 'RING_VORTEX' | 'LANCE_RAY' | 'WALL';
export type PositionType = 'projection' | 'station';
export type SigilKind = 'effector' | 'augmentor';
export type AugmentorType = 'position' | 'form';
export type PlacementState = 'placed' | 'activated';
export type ExecutionMode = 'edit' | 'preview' | 'replay';
export type GlyphSourceKind = 'workshop' | 'pvp';
export type Direction = 'up' | 'down' | 'left' | 'right';

// ===== Sigil Asset References =====

export interface SigilAssetRefs {
    coverAsset: string;    // Standardized cover asset URL or data URL
    textureKey?: string;   // Phaser — atlas frame name (e.g. 'eff-fire')
    svgPath?: string;      // Optional legacy SVG path (backend/edge compat)
}

// ===== Sigil =====
// Discriminated union — kept as a type since interfaces can't express unions directly.
// Each variant below is its own interface for clarity and reuse.

export type SigilType = 'effector' | 'form' | 'position';

export interface EffectorSigil extends SigilAssetRefs {
    id: string;
    label: string;
    type: 'effector';
    sigilType?: 'effector';
    element: Element;
    elementId?: string;
    baseHitDamage?: number;
    tier: number;
    description: string;
}

export interface PositionSigil extends SigilAssetRefs {
    id: string;
    label: string;
    type: 'augmentor';
    sigilType?: 'position';
    augmentorType: 'position';
    positionType?: PositionType;
    tier: number;
    description: string;
}

export interface FormSigil extends SigilAssetRefs {
    id: string;
    label: string;
    type: 'augmentor';
    sigilType?: 'form';
    augmentorType: 'form';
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
}

export type PositionAugmentorSigil = PositionSigil;
export type FormAugmentorSigil = FormSigil;
export type Sigil = EffectorSigil | PositionSigil | FormSigil;

// ===== Stroke Data for custom drawn glyphs =====

export interface StrokePoint {
    x: number;
    y: number;
}

// ===== Tier =====

export interface Tier {
    id: string;
    level: number;
    positionSlotCount: number;   // 4 at tier 1 — up, down, left, right
    formSlotCount: number;        // 4 at tier 1 — NE, SE, SW, NW
}

// ===== Glyph =====

export interface GlyphComposition {
    effector?: {
        sigilId?: string;
        label?: string;
        element?: Element;
        customCrop?: string; // Data URL or asset path
        confidence?: number;
    };
    directions: {
        top?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; positionType?: PositionType };
        right?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; positionType?: PositionType };
        bottom?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; positionType?: PositionType };
        left?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; positionType?: PositionType };
    };
    formAugmentors: {
        topLeft?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; formType?: FormType };
        topRight?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; formType?: FormType };
        bottomLeft?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; formType?: FormType };
        bottomRight?: { sigilId?: string; label?: string; customCrop?: string; confidence?: number; formType?: FormType };
    };
    forms?: string[];
    /** Saved vector strokes for replay (Atrament StrokeData or raw StrokePoint arrays) */
    strokes?: unknown[];
}

/** Alias for backwards-compatibility with legacy references */
export type WorkshopGlyphComposition = GlyphComposition;

export interface GlyphBase {
    id: string;
    userId?: string;
    name?: string;
    description?: string;
    element?: Element | string;
    tier: number;
    isPublic?: boolean;
    schemaId?: string;
    /** Standardized asset reference URL (maps directly to Supabase cover_asset) */
    coverAsset?: string;
    composition: GlyphComposition;
}

/**
 * Canonical unified WorkshopGlyph representing a constructed, saved, or active spell glyph.
 * Used consistently across Workshop catalog, Hotbar, Phaser gameplay, and Supabase database.
 */
export interface WorkshopGlyph extends GlyphBase {
    name: string;
    description: string;
    element: Element | string;
    author?: string | null;
    createdAt?: string;
    savedAt?: string;
    confidenceScore?: number;
    ringClosed?: boolean;
    state?: 'draft' | 'editing' | 'saved';
    /** @deprecated Use state instead */
    isDraft?: boolean;
    /** @deprecated Use state instead */
    isUnsaved?: boolean;
    /** @deprecated Use state instead */
    engravedState?: 'draft' | 'engraved';
    livePreview?: string;
}

/** Alias for backwards-compatibility with components importing WorkshopGlyphItem */
export type WorkshopGlyphItem = WorkshopGlyph;

export interface PvPGlyph extends GlyphBase {
    sourceGlyphId: string;   // traceability to the WorkshopGlyph it was copied from
    consumed: boolean;        // one-way; true once cast
}

// ===== Schema (reusable template) =====

export interface Schema {
    id: string;
    label: string;
    tierId: string;
    positionSlots: (string | null)[];
    formSlots: (string | null)[];
    centerSlot: string | null;
}

// ===== Transform & Active Instance =====

export interface Transform {
    position: { x: number; y: number };
    direction: Direction;
}

export interface ActiveGlyphInstance {
    id: string;
    glyphId: string;
    transform: Transform;
    state: PlacementState;
}

// ===== Scene Glyph Inventory =====

export interface SceneGlyphInventory {
    mode: ExecutionMode;
    instances: ActiveGlyphInstance[];
}

export interface Stroke {
    id: string;
    points: StrokePoint[];
    tool: 'pen' | 'eraser';
    timestamp: number;
}

// ===== Solidity Analysis & Diagnostics =====

export interface BoundingBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface SlotSolidityAnalysis {
    effector: boolean;
    directions: {
        top: boolean;
        right: boolean;
        bottom: boolean;
        left: boolean;
    };
    formAugmentors: {
        topLeft: boolean;
        topRight: boolean;
        bottomLeft: boolean;
        bottomRight: boolean;
    };
}

export type SlotAccuracies = Partial<{
    effector: number;
    top: number;
    right: number;
    bottom: number;
    left: number;
    topLeft: number;
    topRight: number;
    bottomLeft: number;
    bottomRight: number;
}> | Record<string, number>;

export interface SlotErrorDetail {
    type:
        | 'low_accuracy'
        | 'type_mismatch'
        | 'form_mismatch'
        | 'position_mismatch'
        | 'unrecognized'
        | 'missing'
        | 'cardinal_too_short';
    message: string;
}

export interface SolidityAnalysis {
    isSolid: boolean;
    slots: SlotSolidityAnalysis;
    reasons: string[];
    formType?: FormType | null;
    positionType?: PositionType | null;
    lowAccuracySlots: string[];
    accuracies: Record<string, number>;
    slotErrors: Record<string, SlotErrorDetail[]>;
}

export interface SolidityOptions {
    /**
     * When true (default for local client UX), a non-empty `composition.strokes`
     * array with a valid element short-circuits slot checks. Server endpoints
     * pass `false` so modified clients cannot bypass validation via fake strokes.
     */
    allowStrokeShortcut?: boolean;
}

export interface SoliditySemanticCrop {
    key?: string;
    dataUrl?: string | null;
    recognition: {
        sigilId?: string | null;
        label?: string | null;
        confidence?: number | null;
    };
}

export interface SolidityCompositionAnalysis {
    rawCrops?: unknown[];
    effectorBBox?: BoundingBox;
    spatial?: {
        center?: { x: number; y: number };
        region?: { left: number; right: number; top: number; bottom: number };
        effectorComponents?: { bbox: BoundingBox }[];
        directions?: Partial<Record<'top' | 'right' | 'bottom' | 'left', { bbox: BoundingBox } | undefined>>;
        forms?: Partial<Record<'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight', { bbox: BoundingBox }[]>>;
    };
    semanticCrops: Record<string, SoliditySemanticCrop>;
    summary?: {
        effectorCount: number;
        directionsCount: number;
        formsCount: number;
        totalComponents: number;
    };
}

export interface CanvasSigilError {
    key: string;
    title: string;
    label: string;
    errorType:
        | 'low_accuracy'
        | 'type_mismatch'
        | 'form_mismatch'
        | 'position_mismatch'
        | 'unrecognized'
        | 'missing'
        | 'cardinal_too_short'
        | 'invalid';
    message: string;
    confidence?: number | null;
    bbox: BoundingBox;
}

// ===== Shared Element Catalog Types =====

export interface ElementItem {
    id: string;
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
