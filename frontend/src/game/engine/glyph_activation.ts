/**
 * @file glyph_activation.ts
 * @description Glyph Activation Engine.
 * Reads full glyph composition (Effector, Diagonal Form Augmentors, Cardinal Position Anchors),
 * resolves element/effect payloads from stores, assembles concrete Shape × Behavior Phenomenon
 * subclasses via `PhenomenonAssembler`, and instantiates the matching Phaser visual spell entity.
 */

import Phaser from 'phaser';
import toast from 'react-hot-toast';
import type {
  Element,
  FormType,
  GlyphComposition,
  PositionType,
  WorkshopGlyphItem,
} from '../../types/glyph_types';
import type {
  EffectorData,
  FormSigilData,
  PositionSigilData,
  StatusEffectPayload,
} from '../../types/phenomenon_types';
import { tilesToPx } from '../config/tile_config';
import { getDefaultProjectileAngleRad, sampleDirectionVarianceRad } from '../config/projectile_config';
import { inferPositionType } from '../../lib/glyph_helpers/sigils';
import { PhenomenonAssembler } from './phenomenon_assembler';
import type { BasePhenomenon } from './phenomenon';
import {
  ElementalBallSpell,
  SphereSpellEntity,
  VortexSpellEntity,
  SpearSpellEntity,
  WallSpellEntity,
  StationaryZoneSpellEntity,
} from '../entities/ElementalBallSpell';
import { useElementsStore } from '../../lib/stores/elements_store';
import { useEffectsStore } from '../../lib/stores/effects_store';
import { useAdminSigilsStore } from '../../lib/stores/admin_sigils_store';

export type ActivationState = 'placed' | 'held';
export type CardinalDirection = 'north' | 'south' | 'east' | 'west';

/**
 * Calculates the cardinal direction a placed glyph faces.
 * A placed glyph ALWAYS faces opposite (away from) the surface it was placed on.
 */
export function getPlacedFacingDirection(surface?: string): CardinalDirection {
  switch (surface?.toLowerCase()) {
    case 'ground':
    case 'floor':
    case 'bottom':
      return 'north';
    case 'ceiling':
    case 'top':
    case 'roof':
      return 'south';
    case 'wall_left':
    case 'left_wall':
    case 'left':
      return 'east';
    case 'wall_right':
    case 'right_wall':
    case 'right':
      return 'west';
    default:
      return 'north';
  }
}

export interface InEngineGameplayGlyph {
  uuid?: string;
  glyphId?: string;
  glyphName?: string;
  element?: string;
  tier?: number;
  color?: number;
  composition?: Record<string, any>;
  surface?: string;
  state?: 'held' | 'placed';
  x?: number;
  y?: number;
  facingDirection?: CardinalDirection;
  glyphData?: WorkshopGlyphItem;
}

export interface BaseActivationParams {
  scene: Phaser.Scene & {
    floorGroup?: Phaser.Physics.Arcade.StaticGroup;
    dummy?: any;
    walkingSurfaceY?: number;
  };
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph | any;
  targets?: Phaser.GameObjects.GameObject | Phaser.GameObjects.GameObject[] | Phaser.Physics.Arcade.Group | any;
}

export interface PlacedActivationParams extends BaseActivationParams {
  state: 'placed';
  origin: { x: number; y: number };
  direction: CardinalDirection;
  isFacingLeft?: boolean;
}

export interface HeldActivationParams extends BaseActivationParams {
  state: 'held';
  origin: { x: number; y: number };
  target: { x: number; y: number };
}

export type ActivationParams = PlacedActivationParams | HeldActivationParams;

export interface ActivationResult {
  success: boolean;
  element: string;
  spellType: string;
  spellObject?: ElementalBallSpell;
  phenomenon?: BasePhenomenon;
  state: ActivationState;
}

export const ELEMENTAL_COLORS: Record<string, number> = {
  Fire: 0xef4444,
  Water: 0x0077be,
  Earth: 0x784421,
  Air: 0xe0e3e5,
};

export interface ElementKinematics {
  baseInitialSpeedTiles: number;
  baseAccelerationTilesPerSec2: number;
  baseMaxSpeedTiles: number;
}

export const ELEMENT_KINEMATICS: Record<Element, ElementKinematics> = {
  air: { baseInitialSpeedTiles: 2.8, baseAccelerationTilesPerSec2: 20.0, baseMaxSpeedTiles: 10.5 },
  fire: { baseInitialSpeedTiles: 2.2, baseAccelerationTilesPerSec2: 15.0, baseMaxSpeedTiles: 8.8 },
  water: { baseInitialSpeedTiles: 1.8, baseAccelerationTilesPerSec2: 12.0, baseMaxSpeedTiles: 7.5 },
  earth: { baseInitialSpeedTiles: 0.8, baseAccelerationTilesPerSec2: 6.0, baseMaxSpeedTiles: 4.6 },
};

/**
 * Resolves standard elemental type string and numeric color hex from glyph metadata + elements store.
 */
export function resolveGlyphElement(
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph
): { element: Element; color: number } {
  const rawElement =
    glyph.element ??
    ('composition' in glyph ? (glyph.composition as GlyphComposition | undefined)?.effector?.element : undefined) ??
    '';
  const element = (typeof rawElement === 'string' && rawElement ? rawElement.toLowerCase() : 'fire') as Element;

  let color = ELEMENTAL_COLORS.Fire;
  if (element === 'water') color = ELEMENTAL_COLORS.Water;
  else if (element === 'earth') color = ELEMENTAL_COLORS.Earth;
  else if (element === 'air') color = ELEMENTAL_COLORS.Air;

  const storedElement = useElementsStore.getState().getElementById(element.toUpperCase());
  if (storedElement?.primaryColor) {
    const parsed = parseInt(storedElement.primaryColor.replace('#', ''), 16);
    if (!isNaN(parsed)) {
      color = parsed;
    }
  }

  return { element, color };
}

/**
 * Parses diagonal form augmentors from the glyph composition into FormSigilData
 * strictly from the database-backed `useAdminSigilsStore` (no hardcoded defaults).
 */
export function resolveGlyphForm(glyph: WorkshopGlyphItem | InEngineGameplayGlyph): FormSigilData {
  const composition = ('composition' in glyph ? glyph.composition : undefined) as GlyphComposition | undefined;
  const adminSigils = useAdminSigilsStore.getState().sigils;
  const formSigils = adminSigils.filter(
    (s) => s.sigilType === 'form' || (s.type === 'augmentor' && s.augmentorType === 'form')
  );

  let matchedSigil = undefined as (typeof adminSigils)[number] | undefined;

  const augmentorSlots = composition?.formAugmentors
    ? Object.values(composition.formAugmentors).filter(Boolean)
    : [];

  for (const slot of augmentorSlots) {
    if (!slot) continue;
    if (slot.sigilId) {
      matchedSigil = formSigils.find((s) => s.id === slot.sigilId);
      if (matchedSigil) break;
    }
    if (slot.label) {
      const q = slot.label.trim().toLowerCase();
      matchedSigil = formSigils.find((s) => s.label.toLowerCase() === q);
      if (matchedSigil) break;
    }
    if (slot.formType) {
      matchedSigil = formSigils.find((s) => s.formType === slot.formType);
      if (matchedSigil) break;
    }
    const hay = `${slot.sigilId ?? ''} ${slot.label ?? ''}`.toLowerCase();
    matchedSigil = formSigils.find(
      (s) =>
        (s.formType && hay.includes(s.formType.toLowerCase())) ||
        hay.includes(s.label.toLowerCase()) ||
        hay.includes(s.id.toLowerCase())
    );
    if (matchedSigil) break;
  }

  if (!matchedSigil && Array.isArray(composition?.forms) && composition.forms.length > 0) {
    const f0 = String(composition.forms[0]).toLowerCase();
    matchedSigil = formSigils.find(
      (s) => s.id.toLowerCase() === f0 || s.formType?.toLowerCase() === f0 || f0.includes(s.formType ?? '')
    );
  }

  if (!matchedSigil) {
    const nameStr = `${('name' in glyph ? glyph.name : '') || ''} ${('glyphName' in glyph ? glyph.glyphName : '') || ''}`.toLowerCase();
    matchedSigil = formSigils.find(
      (s) => (s.formType && nameStr.includes(s.formType.toLowerCase())) || nameStr.includes(s.label.toLowerCase())
    );
  }

  if (!matchedSigil) {
    throw new Error(
      'Unable to resolve form sigil from database sigils store. Ensure remote sigils are loaded and the glyph has a valid form augmentor.'
    );
  }

  const missing: string[] = [];
  if (!matchedSigil.shapeType) missing.push('shapeType');
  if (matchedSigil.radiusTiles === undefined || !Number.isFinite(matchedSigil.radiusTiles)) missing.push('radiusTiles');
  if (matchedSigil.penetrationCount === undefined || !Number.isFinite(matchedSigil.penetrationCount)) missing.push('penetrationCount');
  if (matchedSigil.hitDamageMultiplier === undefined || !Number.isFinite(matchedSigil.hitDamageMultiplier)) missing.push('hitDamageMultiplier');
  if (matchedSigil.tickDamageMultiplier === undefined || !Number.isFinite(matchedSigil.tickDamageMultiplier)) missing.push('tickDamageMultiplier');
  if (matchedSigil.intervalMultiplier === undefined || !Number.isFinite(matchedSigil.intervalMultiplier)) missing.push('intervalMultiplier');
  if (matchedSigil.durationMultiplier === undefined || !Number.isFinite(matchedSigil.durationMultiplier)) missing.push('durationMultiplier');
  if (matchedSigil.initialSpeedMultiplier === undefined || !Number.isFinite(matchedSigil.initialSpeedMultiplier)) missing.push('initialSpeedMultiplier');
  if (matchedSigil.accelerationMultiplier === undefined || !Number.isFinite(matchedSigil.accelerationMultiplier)) missing.push('accelerationMultiplier');
  if (matchedSigil.maxSpeedMultiplier === undefined || !Number.isFinite(matchedSigil.maxSpeedMultiplier)) missing.push('maxSpeedMultiplier');
  if (matchedSigil.baseLifetimeSeconds === undefined || !Number.isFinite(matchedSigil.baseLifetimeSeconds)) missing.push('baseLifetimeSeconds');

  if (missing.length > 0) {
    throw new Error(
      `Form sigil "${matchedSigil.id}" is missing required database parameters: ${missing.join(', ')}.`
    );
  }

  return {
    sigilId: matchedSigil.id,
    label: matchedSigil.label,
    shapeType: matchedSigil.shapeType!,
    formType: matchedSigil.formType,
    radiusMeters: matchedSigil.radiusTiles!,
    radiusTiles: matchedSigil.radiusTiles!,
    penetrationCount: matchedSigil.penetrationCount!,
    hitDamageMultiplier: matchedSigil.hitDamageMultiplier!,
    tickDamageMultiplier: matchedSigil.tickDamageMultiplier!,
    intervalMultiplier: matchedSigil.intervalMultiplier!,
    durationMultiplier: matchedSigil.durationMultiplier!,
    initialSpeedMultiplier: matchedSigil.initialSpeedMultiplier!,
    accelerationMultiplier: matchedSigil.accelerationMultiplier!,
    maxSpeedMultiplier: matchedSigil.maxSpeedMultiplier!,
    baseLifetimeSeconds: matchedSigil.baseLifetimeSeconds!,
  };
}

/**
 * Evaluates filled cardinal position slots (`Projection` vs `Station`) to determine whether
 * the summoned phenomenon is `STATIONARY` or `LINEAR_PROJECTILE` with TU/s velocity.
 * Stationary vs Projectile status depends strictly on which position sigil is placed in the
 * cardinal slots (never overridden by slot count or held/placed state).
 */
export function resolveGlyphPosition(
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph,
  _activationState: ActivationState,
  form: FormSigilData
): PositionSigilData {
  const composition = ('composition' in glyph ? glyph.composition : undefined) as GlyphComposition | undefined;
  const adminSigils = useAdminSigilsStore.getState().sigils;
  const dirSlots = composition?.directions
    ? Object.values(composition.directions).filter(Boolean)
    : [];

  let detectedPositionType: PositionType = 'projection';
  let resolvedSigilId: string | undefined;

  for (const slot of dirSlots) {
    if (!slot) continue;
    if (slot.positionType === 'station' || slot.positionType === 'projection') {
      detectedPositionType = slot.positionType;
      resolvedSigilId = slot.sigilId || resolvedSigilId;
      break;
    }
    const matched = slot.sigilId
      ? adminSigils.find(
        (s) =>
          s.id === slot.sigilId ||
          (slot.label && s.label.toLowerCase() === slot.label.toLowerCase())
      )
      : slot.label
        ? adminSigils.find((s) => s.label.toLowerCase() === slot.label!.toLowerCase())
        : undefined;

    if (matched) {
      detectedPositionType = inferPositionType(matched);
      resolvedSigilId = matched.id;
      break;
    }

    const hay = `${slot.sigilId ?? ''} ${slot.label ?? ''}`.toLowerCase();
    if (hay.includes('station')) {
      detectedPositionType = 'station';
      resolvedSigilId = slot.sigilId || 'aug-pos-station';
      break;
    }
    if (slot.sigilId) {
      resolvedSigilId = slot.sigilId;
      detectedPositionType = 'projection';
      break;
    }
  }

  if (detectedPositionType === 'station') {
    return {
      sigilId: resolvedSigilId || 'aug-pos-station',
      label: 'Station',
      behaviorType: 'STATIONARY',
      projectileSpeedTiles: 0,
      projectileSpeed: 0,
    };
  }

  const speedTiles =
    form.shapeType === 'LANCE_RAY'
      ? 11.5
      : form.shapeType === 'WALL'
        ? 5.2
        : form.shapeType === 'RING_VORTEX'
          ? 4.6
          : 7.5;

  return {
    sigilId: resolvedSigilId || 'aug-pos-projection',
    label: 'Projection',
    behaviorType: 'LINEAR_PROJECTILE',
    projectileSpeedTiles: speedTiles,
    projectileSpeed: tilesToPx(speedTiles),
  };
}

/**
 * Resolves Element visual data, base hit damage, and attached StatusEffectPayloads
 * from Supabase-backed `elements_store`, `effects_store`, and `admin_sigils_store`.
 */
function resolveElementPayloads(
  element: Element,
  tier: number,
  effectorSigilId?: string,
  formSigilId?: string
): {
  baseHitDamage: number;
  statusPayloads: StatusEffectPayload[];
  primaryColor: string;
  secondaryColor: string;
  particleVfxKey: string;
} {
  const elemUpper = element.toUpperCase();
  const elementsStore = useElementsStore.getState();
  const effectsStore = useEffectsStore.getState();
  const adminSigils = useAdminSigilsStore.getState();

  const storedElement = elementsStore.getElementById(elemUpper);
  if (!storedElement) {
    throw new Error(`Element "${elemUpper}" could not be resolved because elements_store is empty or missing this element.`);
  }

  const storedSigil = effectorSigilId ? adminSigils.getSigilById(effectorSigilId) : undefined;
  const storedEffects = elementsStore.getEffectsForElement(elemUpper);

  const rawBaseDamage = storedSigil?.baseHitDamage ?? storedElement.baseHitDamage;
  if (typeof rawBaseDamage !== 'number') {
    throw new Error(`Missing baseHitDamage for element "${elemUpper}" in database store.`);
  }
  const scaledHitDamage = rawBaseDamage + Math.max(0, tier - 1) * 10;

  if (effectsStore.effects.length === 0) {
    throw new Error('Master effects catalog (effects_store) is not loaded from the database.');
  }

  const statusPayloads: StatusEffectPayload[] = storedEffects.map((ef) => {
    const master = effectsStore.getEffectById(ef.effectType);
    if (!master) {
      throw new Error(`Effect definition "${ef.effectType}" for element "${elemUpper}" is missing from effects_store.`);
    }
    return {
      effectType: ef.effectType,
      tickDamage: ef.baseTickDamage ?? master.baseTickDamage ?? 0,
      intervalTicks: ef.intervalTicks || master.defaultIntervalTicks || 10,
      durationTicks: ef.durationTicks || master.defaultDurationTicks || 30,
      magnitude: ef.baseMagnitude ?? master.defaultMagnitude ?? null,
      attributes: master.attributes,
    };
  });

  // Apply sigil_effect_overrides for both the effector sigil and the form sigil
  const applyOverrides = (sigilId?: string) => {
    if (!sigilId) return;
    const overrides = adminSigils.sigilOverrides[sigilId];
    if (!overrides || overrides.length === 0) return;

    for (const ov of overrides) {
      const existingIdx = statusPayloads.findIndex((p) => p.effectType === ov.effectType);
      if (ov.isExcluded) {
        if (existingIdx >= 0) {
          statusPayloads.splice(existingIdx, 1);
        }
        continue;
      }

      const master = effectsStore.getEffectById(ov.effectType);
      if (existingIdx >= 0) {
        const cur = statusPayloads[existingIdx];
        statusPayloads[existingIdx] = {
          ...cur,
          tickDamage: Math.round(cur.tickDamage * ov.tickDamageMult),
          intervalTicks: ov.intervalTicksOverride ?? cur.intervalTicks,
          durationTicks: ov.durationTicksOverride ?? cur.durationTicks,
        };
      } else if (master) {
        statusPayloads.push({
          effectType: master.id,
          tickDamage: Math.round((master.baseTickDamage ?? 0) * ov.tickDamageMult),
          intervalTicks: ov.intervalTicksOverride ?? master.defaultIntervalTicks ?? 10,
          durationTicks: ov.durationTicksOverride ?? master.defaultDurationTicks ?? 30,
          magnitude: master.defaultMagnitude ?? null,
          attributes: master.attributes,
        });
      }
    }
  };

  applyOverrides(effectorSigilId);
  applyOverrides(formSigilId);

  return {
    baseHitDamage: scaledHitDamage,
    statusPayloads,
    primaryColor: storedElement.primaryColor,
    secondaryColor: storedElement.secondaryColor,
    particleVfxKey: storedElement.particleVfxKey,
  };
}

/**
 * Assembles a concrete Shape × Behavior BasePhenomenon subclass from the glyph composition.
 */
export function assemblePhenomenonFromGlyph(
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph,
  origin: { x: number; y: number },
  directionVector: { x: number; y: number },
  element: Element,
  color: number,
  activationState: ActivationState = 'held'
): BasePhenomenon {
  const composition = ('composition' in glyph ? glyph.composition : undefined) as GlyphComposition | undefined;
  const effectorSigilId = composition?.effector?.sigilId;
  const tier = glyph.tier ?? 1;

  const form = resolveGlyphForm(glyph);
  const position = resolveGlyphPosition(glyph, activationState, form);
  const resolvedElement = resolveElementPayloads(element, tier, effectorSigilId, form.sigilId);
  const hexColor = '#' + color.toString(16).padStart(6, '0');

  const kinematics = ELEMENT_KINEMATICS[element] ?? ELEMENT_KINEMATICS.fire;
  const effector: EffectorData = {
    sigilId: effectorSigilId ?? `eff-${element}`,
    label: composition?.effector?.label ?? `${element.toUpperCase()} Burst`,
    elementId: element,
    baseHitDamage: resolvedElement.baseHitDamage,
    baseInitialSpeedTiles: kinematics.baseInitialSpeedTiles,
    baseAccelerationTilesPerSec2: kinematics.baseAccelerationTilesPerSec2,
    baseMaxSpeedTiles: kinematics.baseMaxSpeedTiles,
    statusPayloads: resolvedElement.statusPayloads,
    elementVisualData: {
      elementId: element,
      primaryColor: resolvedElement.primaryColor || hexColor,
      secondaryColor: resolvedElement.secondaryColor,
      particleVfxKey: resolvedElement.particleVfxKey,
    },
  };

  return PhenomenonAssembler.assemble(
    effector,
    form,
    position,
    { x: origin.x, y: origin.y, z: 0 },
    { x: directionVector.x, y: directionVector.y, z: 0 }
  );
}

function cardinalToAngleRad(dir?: CardinalDirection): number {
  switch (dir) {
    case 'north':
      return -Math.PI / 2;
    case 'south':
      return Math.PI / 2;
    case 'west':
      return Math.PI;
    case 'east':
    default:
      return 0;
  }
}

/**
 * Computes the deterministic nominal 2D summon angle (radians, 0 = East, -PI/2 = North)
 * strictly from the parchment's Normal N + Flat Tangent F basis and filled cardinal slots:
 * - Held parchment: aiming vector (`origin -> target`) defines the parchment's Normal N,
 *   and F is the perpendicular tangent along the parchment's flat.
 * - Placed parchment: surface facing ('north' on ground, 'south' on ceiling, 'east'/'west' on walls)
 *   defines Normal N, and F runs along the parchment's flat (oriented by `isFacingLeft` when placed).
 * - Cardinal skew:
 *   - All 4 cardinal slots filled (or balanced opposing slots) -> 0° skew (strictly along N).
 *   - Partial cardinal slots -> normalized linear combination `c_normal * N + c_flat * F`
 *     (`top` = along N, `top + right` = +45° diagonal from flat, `right` = +90° along flat, etc.).
 * Works identically in testing and live gameplay (never auto-aims toward scene targets/dummies).
 */
export function computeNominalGlyphDirectionAngleRad(
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph,
  params: ActivationParams
): number {
  const composition = ('composition' in glyph ? glyph.composition : undefined) as GlyphComposition | undefined;
  const dirs = composition?.directions;
  const hasTop = Boolean(dirs?.top);
  const hasRight = Boolean(dirs?.right);
  const hasBottom = Boolean(dirs?.bottom);
  const hasLeft = Boolean(dirs?.left);

  // 1. Determine base parchment Normal angle (thetaBase) and Flat Tangent orientation (flatSign)
  let thetaBase: number;
  let flatSign = 1;

  if (params.state === 'held') {
    const dx = params.target.x - params.origin.x;
    const dy = params.target.y - params.origin.y;
    thetaBase = Math.hypot(dx, dy) > 1e-3 ? Math.atan2(dy, dx) : getDefaultProjectileAngleRad();
  } else {
    const facingDir: CardinalDirection = params.direction || 'north';
    thetaBase = cardinalToAngleRad(facingDir);
    if ((facingDir === 'north' || facingDir === 'south') && params.isFacingLeft) {
      flatSign = -1;
    }
  }

  // Unit Normal N (perpendicular to parchment flat) & Unit Flat Tangent F (parallel to parchment flat)
  // Check at thetaBase = -PI/2 (horizontal floor facing East, flatSign = +1):
  //   N = (0, -1) [Straight Up], F = (+1, 0) [Straight East]
  //   top only -> (0, -1) Up; top + right -> (+0.707, -0.707) Up-East diagonal; right only -> (+1, 0) East
  const nx = Math.cos(thetaBase);
  const ny = Math.sin(thetaBase);
  const fx = flatSign * -Math.sin(thetaBase);
  const fy = flatSign * Math.cos(thetaBase);

  const allFourFilled = hasTop && hasRight && hasBottom && hasLeft;
  const cNormal = (hasTop ? 1 : 0) - (hasBottom ? 1 : 0);
  const cFlat = (hasRight ? 1 : 0) - (hasLeft ? 1 : 0);

  if (allFourFilled || (cNormal === 0 && cFlat === 0)) {
    return thetaBase;
  }

  const vx = cNormal * nx + cFlat * fx;
  const vy = cNormal * ny + cFlat * fy;
  if (Math.hypot(vx, vy) <= 1e-5) {
    return thetaBase;
  }

  return Math.atan2(vy, vx);
}

/**
 * Resolves the cast direction angle (radians) by adding organic per-cast random angular variance
 * on top of the parchment-relative nominal direction + cardinal anchor skew so firing the same
 * glyph twice produces slightly different angle skew.
 */
export function resolvePhenomenonDirectionAngleRad(
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph,
  params: ActivationParams,
  _form?: FormSigilData,
  _position?: PositionSigilData
): number {
  const nominalAngle = computeNominalGlyphDirectionAngleRad(glyph, params);
  return nominalAngle + sampleDirectionVarianceRad();
}

/**
 * Executes the full activation pipeline for a glyph:
 * resolves Element + Form + Position + Direction -> assembles Phenomenon subclass -> instantiates Phaser visual spell.
 */
export function executeGlyphActivation(params: ActivationParams): ActivationResult {
  const { scene, state } = params;

  const rawGlyph = params.glyph;
  const glyph: WorkshopGlyphItem | InEngineGameplayGlyph =
    'glyphData' in rawGlyph && rawGlyph.glyphData ? rawGlyph.glyphData : rawGlyph;

  const { element, color } = resolveGlyphElement(glyph);
  const form = resolveGlyphForm(glyph);
  const position = resolveGlyphPosition(glyph, state, form);

  const aimAngle = resolvePhenomenonDirectionAngleRad(glyph, params, form, position);
  const dirVec = { x: Math.cos(aimAngle), y: Math.sin(aimAngle) };

  // Both projectiles and stationary phenomena originate directly from the parchment (`params.origin`).
  let spawnX = params.origin.x;
  let spawnY = params.origin.y;

  if (state === 'placed') {
    const facingDir: CardinalDirection = params.direction || 'north';
    if (position.behaviorType === 'STATIONARY') {
      if (form.shapeType === 'RING_VORTEX') {
        // Offset vortex center slightly along its resolved direction so its narrow base sits right on the parchment
        spawnX += dirVec.x * tilesToPx(0.55);
        spawnY += dirVec.y * tilesToPx(0.55);
      } else if (form.shapeType !== 'WALL') {
        if (facingDir === 'north') spawnY -= tilesToPx(0.24);
        else if (facingDir === 'south') spawnY += tilesToPx(0.24);
        else if (facingDir === 'east') spawnX += tilesToPx(0.3);
        else if (facingDir === 'west') spawnX -= tilesToPx(0.3);
      }
    } else if (form.shapeType !== 'WALL') {
      if (facingDir === 'north') {
        spawnY -= form.shapeType === 'RING_VORTEX' ? tilesToPx(0.5) : tilesToPx(0.28);
      } else if (facingDir === 'south') {
        spawnY += tilesToPx(0.28);
      } else if (facingDir === 'east') {
        spawnX += tilesToPx(0.32);
      } else if (facingDir === 'west') {
        spawnX -= tilesToPx(0.32);
      }
    }
    spawnGroundActivationRing(scene, params.origin.x, params.origin.y, color);
  } else {
    // Held parchment activation ('held'): spawns cleanly in front of the parchment (`params.origin`)
    if (position.behaviorType === 'LINEAR_PROJECTILE') {
      const launchClearancePx = tilesToPx(0.28);
      spawnX += dirVec.x * launchClearancePx;
      spawnY += dirVec.y * launchClearancePx;
    } else if (form.shapeType === 'RING_VORTEX') {
      spawnX += dirVec.x * tilesToPx(0.55);
      spawnY += dirVec.y * tilesToPx(0.55);
    }
    spawnCastFlash(scene, params.origin.x, params.origin.y, color);
  }

  let phenomenon: BasePhenomenon;
  try {
    phenomenon = assemblePhenomenonFromGlyph(
      glyph,
      { x: spawnX, y: spawnY },
      dirVec,
      element,
      color,
      state
    );
  } catch (err: any) {
    const message = err?.message || 'Failed to assemble phenomenon from database stores.';
    console.error('[glyph_activation] Activation aborted:', err);
    toast.error(message);
    return {
      success: false,
      element,
      spellType: '',
      state,
    };
  }

  const isStationary = phenomenon.movementState.type === 'STATIONARY';
  const speedTiles =
    phenomenon.movementState.type === 'LINEAR_PROJECTILE'
      ? phenomenon.movementState.initialSpeedTiles ?? phenomenon.movementState.speedTiles ?? 7.5
      : 0;
  const speedPx = tilesToPx(speedTiles);

  const vx = isStationary ? 0 : Math.cos(aimAngle) * speedPx;
  const vy = isStationary ? 0 : Math.sin(aimAngle) * speedPx;

  const behaviorSlug: 'stationary' | 'projectile' = isStationary ? 'stationary' : 'projectile';
  const shapeSlug = phenomenon.blueprint.shape.shapeType.toLowerCase();
  const spellType = `${element}_${shapeSlug}_${behaviorSlug}`;

  const targets = params.targets ?? (scene as any).dummy ?? (scene as any).combatTargets;

  const radiusTiles = phenomenon.blueprint.shape.radiusTiles ?? 0.45;
  const visualRadiusPx = Math.max(12, Math.round(tilesToPx(radiusTiles) * 0.44));

  const entityConfig = {
    x: spawnX,
    y: spawnY,
    color,
    element,
    vx,
    vy,
    radius: visualRadiusPx,
    floorGroup: scene.floorGroup,
    targets,
    phenomenon,
    lifespan: phenomenon.blueprint.lifetimeTicks * 100,
  };

  let spellObject: ElementalBallSpell;
  if (phenomenon.blueprint.shape.shapeType === 'WALL') {
    spellObject = new WallSpellEntity(scene, entityConfig);
  } else if (isStationary) {
    spellObject =
      phenomenon.blueprint.shape.shapeType === 'RING_VORTEX'
        ? new VortexSpellEntity(scene, entityConfig)
        : new StationaryZoneSpellEntity(scene, entityConfig);
  } else if (phenomenon.blueprint.shape.shapeType === 'RING_VORTEX') {
    spellObject = new VortexSpellEntity(scene, entityConfig);
  } else if (phenomenon.blueprint.shape.shapeType === 'LANCE_RAY') {
    spellObject = new SpearSpellEntity(scene, entityConfig);
  } else {
    spellObject = new SphereSpellEntity(scene, entityConfig);
  }

  if (scene.cameras?.main) {
    scene.cameras.main.shake(120, 0.003);
  }

  const glyphId = ('uuid' in glyph ? glyph.uuid : undefined) ?? ('id' in glyph ? glyph.id : undefined);
  const glyphName = ('name' in glyph ? glyph.name : undefined) ?? ('glyphName' in glyph ? glyph.glyphName : undefined);

  window.dispatchEvent(
    new CustomEvent('glyph-activated', {
      detail: {
        uuid: glyphId,
        glyphName,
        element,
        shapeType: phenomenon.blueprint.shape.shapeType,
        behaviorType: phenomenon.movementState.type,
        state,
        spellType,
        x: spawnX,
        y: spawnY,
      },
    })
  );

  return {
    success: true,
    element,
    spellType,
    spellObject,
    phenomenon,
    state,
  };
}

// ================= Ground & Cast Visuals =================

function spawnGroundActivationRing(scene: Phaser.Scene, x: number, y: number, color: number): void {
  const ring = scene.add.ellipse(x, y - 4, 48, 18);
  ring.setStrokeStyle(3, color, 0.95);
  ring.setDepth(15);

  scene.tweens.add({
    targets: ring,
    scaleX: 2.8,
    scaleY: 2.4,
    alpha: 0,
    duration: 380,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });
}

function spawnCastFlash(scene: Phaser.Scene, x: number, y: number, color: number): void {
  const flash = scene.add.circle(x, y, 16, color, 0.85);
  flash.setBlendMode(Phaser.BlendModes.ADD);
  flash.setDepth(22);

  scene.tweens.add({
    targets: flash,
    scaleX: 2.0,
    scaleY: 2.0,
    alpha: 0,
    duration: 200,
    ease: 'Quad.easeOut',
    onComplete: () => flash.destroy(),
  });
}
