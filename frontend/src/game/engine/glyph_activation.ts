/**
 * @file glyph_activation.ts
 * @description Glyph Activation Engine.
 * Reads full glyph composition (Effector, Diagonal Form Augmentors, Cardinal Position Anchors),
 * resolves element/effect payloads from stores, assembles concrete Shape × Behavior Phenomenon
 * subclasses via `PhenomenonAssembler`, and instantiates the matching Phaser visual spell entity.
 */

import Phaser from 'phaser';
import type {
  Element,
  FormType,
  GlyphComposition,
  WorkshopGlyphItem,
} from '../../types/glyph_types';
import type {
  EffectorData,
  FormSigilData,
  PositionSigilData,
  StatusEffectPayload,
} from '../../types/phenomenon_types';
import { tilesToPx } from '../config/tile_config';
import { getDefaultProjectileAngleRad } from '../config/projectile_config';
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
  Air: 0xd8efff,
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
 * governing shape (`SPHERE`, `RING_VORTEX`, `LANCE_RAY`), radius in Tile Units, and multipliers.
 */
export function resolveGlyphForm(glyph: WorkshopGlyphItem | InEngineGameplayGlyph): FormSigilData {
  const composition = ('composition' in glyph ? glyph.composition : undefined) as GlyphComposition | undefined;
  const adminSigils = useAdminSigilsStore.getState().sigils;

  let detectedForm: FormType | undefined;
  let resolvedSigilId = 'form-condense';

  const augmentorSlots = composition?.formAugmentors
    ? Object.values(composition.formAugmentors).filter(Boolean)
    : [];

  for (const slot of augmentorSlots) {
    if (!slot) continue;
    if (slot.formType) {
      detectedForm = slot.formType;
      resolvedSigilId = slot.sigilId || resolvedSigilId;
      break;
    }
    const sigilMatch = slot.sigilId
      ? adminSigils.find((s) => s.id === slot.sigilId || s.label.toLowerCase() === slot.label?.toLowerCase())
      : undefined;
    if (sigilMatch?.formType) {
      detectedForm = sigilMatch.formType;
      resolvedSigilId = sigilMatch.id;
      break;
    }
    const hay = `${slot.sigilId ?? ''} ${slot.label ?? ''}`.toLowerCase();
    if (hay.includes('dash') || hay.includes('spear') || hay.includes('lance')) {
      detectedForm = 'dash';
      resolvedSigilId = slot.sigilId || 'aug-form-dash';
      break;
    }
    if (hay.includes('whirl') || hay.includes('vortex') || hay.includes('ring')) {
      detectedForm = 'whirl';
      resolvedSigilId = slot.sigilId || 'aug-form-whirl';
      break;
    }
    if (hay.includes('compress') || hay.includes('wall') || hay.includes('aegis')) {
      detectedForm = 'compress';
      resolvedSigilId = slot.sigilId || 'aug-form-compress';
      break;
    }
    if (hay.includes('condense') || hay.includes('sphere') || hay.includes('orb')) {
      detectedForm = 'condense';
      resolvedSigilId = slot.sigilId || 'aug-form-condense';
      break;
    }
  }

  // Fallback check in forms[] or glyph name
  if (!detectedForm && Array.isArray(composition?.forms) && composition.forms.length > 0) {
    const f0 = String(composition.forms[0]).toLowerCase();
    if (f0.includes('dash')) detectedForm = 'dash';
    else if (f0.includes('whirl')) detectedForm = 'whirl';
    else if (f0.includes('compress')) detectedForm = 'compress';
    else if (f0.includes('condense')) detectedForm = 'condense';
  }

  if (!detectedForm) {
    const nameStr = `${('name' in glyph ? glyph.name : '') || ''} ${('glyphName' in glyph ? glyph.glyphName : '') || ''}`.toLowerCase();
    if (nameStr.includes('dash') || nameStr.includes('spear') || nameStr.includes('lance') || nameStr.includes('gale')) {
      detectedForm = 'dash';
    } else if (nameStr.includes('vortex') || nameStr.includes('whirl')) {
      detectedForm = 'whirl';
    } else if (nameStr.includes('aegis') || nameStr.includes('wall') || nameStr.includes('bastion') || nameStr.includes('compress')) {
      detectedForm = 'compress';
    } else {
      detectedForm = 'condense';
    }
  }

  switch (detectedForm) {
    case 'dash':
      return {
        sigilId: resolvedSigilId,
        label: 'Spear / Dash Form',
        shapeType: 'LANCE_RAY',
        formType: 'dash',
        radiusMeters: 0.42,
        radiusTiles: 0.42,
        penetrationCount: 3,
        hitDamageMultiplier: 1.25,
        tickDamageMultiplier: 0.85,
        intervalMultiplier: 1.0,
        durationMultiplier: 1.0,
        baseLifetimeSeconds: 2.5,
      };
    case 'whirl':
      return {
        sigilId: resolvedSigilId,
        label: 'Ring Vortex Form',
        shapeType: 'RING_VORTEX',
        formType: 'whirl',
        radiusMeters: 1.15,
        radiusTiles: 1.15,
        penetrationCount: 6,
        hitDamageMultiplier: 0.72,
        tickDamageMultiplier: 1.35,
        intervalMultiplier: 0.8,
        durationMultiplier: 1.25,
        baseLifetimeSeconds: 4.5,
      };
    case 'compress':
      return {
        sigilId: resolvedSigilId,
        label: 'Wall / Compress Form',
        shapeType: 'WALL',
        formType: 'compress',
        radiusMeters: 0.85,
        radiusTiles: 0.85,
        penetrationCount: 8,
        hitDamageMultiplier: 1.35,
        tickDamageMultiplier: 1.15,
        intervalMultiplier: 1.0,
        durationMultiplier: 1.25,
        baseLifetimeSeconds: 5.5,
      };
    case 'condense':
    default:
      return {
        sigilId: resolvedSigilId,
        label: 'Sphere / Orb Form',
        shapeType: 'SPHERE',
        formType: 'condense',
        radiusMeters: 0.48,
        radiusTiles: 0.48,
        penetrationCount: 1,
        hitDamageMultiplier: 1.0,
        tickDamageMultiplier: 1.0,
        intervalMultiplier: 1.0,
        durationMultiplier: 1.0,
        baseLifetimeSeconds: 3.5,
      };
  }
}

/**
 * Evaluates cardinal position slots + activation context to determine whether the spell is
 * `STATIONARY` (anchored zone / wall / vortex) or `LINEAR_PROJECTILE` with TU/s velocity.
 */
export function resolveGlyphPosition(
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph,
  activationState: ActivationState,
  form: FormSigilData
): PositionSigilData {
  const composition = ('composition' in glyph ? glyph.composition : undefined) as GlyphComposition | undefined;
  const dirs = composition?.directions;

  const hasTop = Boolean(dirs?.top);
  const hasBottom = Boolean(dirs?.bottom);
  const hasLeft = Boolean(dirs?.left);
  const hasRight = Boolean(dirs?.right);

  const allFourFilled = hasTop && hasBottom && hasLeft && hasRight;
  const symmetricOpposing =
    (hasTop && hasBottom && !hasLeft && !hasRight) ||
    (hasLeft && hasRight && !hasTop && !hasBottom);

  const isStationary =
    allFourFilled ||
    symmetricOpposing ||
    (activationState === 'placed' && form.shapeType === 'WALL');

  if (isStationary) {
    return {
      sigilId: 'pos-stationary',
      label: 'Stationary Anchor',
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
    sigilId: 'pos-projectile',
    label: 'Linear Projectile',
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
  effectorSigilId?: string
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
  const storedSigil = effectorSigilId ? adminSigils.getSigilById(effectorSigilId) : undefined;
  const storedEffects = elementsStore.getEffectsForElement(elemUpper);

  const fallbackHex =
    '#' + (ELEMENTAL_COLORS[element.charAt(0).toUpperCase() + element.slice(1)] ?? 0xef4444).toString(16).padStart(6, '0');

  const rawBaseDamage =
    storedSigil?.baseHitDamage ??
    storedElement?.baseHitDamage ??
    (element === 'earth' ? 40 : element === 'fire' ? 34 : element === 'water' ? 28 : 24);
  const scaledHitDamage = rawBaseDamage + Math.max(0, tier - 1) * 10;

  let statusPayloads: StatusEffectPayload[] = [];
  if (storedEffects.length > 0) {
    statusPayloads = storedEffects.map((ef) => {
      const master = effectsStore.getEffectById(ef.effectType);
      return {
        effectType: ef.effectType,
        tickDamage: ef.baseTickDamage ?? master?.baseTickDamage ?? 0,
        intervalTicks: ef.intervalTicks || master?.defaultIntervalTicks || 10,
        durationTicks: ef.durationTicks || master?.defaultDurationTicks || 30,
        magnitude: ef.baseMagnitude ?? master?.defaultMagnitude ?? null,
        attributes: master?.attributes,
      };
    });
  } else {
    // Fallback canonical defaults when Supabase stores are offline/unloaded
    if (element === 'fire') {
      statusPayloads = [
        { effectType: 'BURNING', tickDamage: 8, intervalTicks: 10, durationTicks: 40 },
        { effectType: 'MELT_ARMOR', tickDamage: 0, intervalTicks: 10, durationTicks: 60, magnitude: -0.2 },
      ];
    } else if (element === 'water') {
      statusPayloads = [
        { effectType: 'SLOW', tickDamage: 0, intervalTicks: 10, durationTicks: 50, magnitude: -0.35 },
        { effectType: 'CHILL', tickDamage: 5, intervalTicks: 10, durationTicks: 30, magnitude: -0.15 },
      ];
    } else if (element === 'earth') {
      statusPayloads = [
        { effectType: 'CRUSH_ARMOR', tickDamage: 0, intervalTicks: 10, durationTicks: 60, magnitude: -5 },
        { effectType: 'CRUSH', tickDamage: 12, intervalTicks: 6, durationTicks: 24 },
      ];
    } else if (element === 'air') {
      statusPayloads = [
        { effectType: 'BLEED_LACERATE', tickDamage: 6, intervalTicks: 5, durationTicks: 30 },
        {
          effectType: 'VORTEX_PULL', tickDamage: 0, intervalTicks: 2, durationTicks: 20, magnitude: -0.3,
          attributes: [{ type: 'PUSH_PULL', mode: 'PULL', origin: 'PHENO_CENTER', strengthTilesPerSec: 1.5 }]
        },
      ];
    } else {
      statusPayloads = [{ effectType: 'BURNING', tickDamage: 6, intervalTicks: 10, durationTicks: 30 }];
    }
  }

  return {
    baseHitDamage: scaledHitDamage,
    statusPayloads,
    primaryColor: storedElement?.primaryColor ?? fallbackHex,
    secondaryColor: storedElement?.secondaryColor ?? '#ffffff',
    particleVfxKey: storedElement?.particleVfxKey ?? 'side_torch',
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

  const resolvedElement = resolveElementPayloads(element, tier, effectorSigilId);
  const hexColor = '#' + color.toString(16).padStart(6, '0');

  const effector: EffectorData = {
    sigilId: effectorSigilId ?? `eff-${element}`,
    label: composition?.effector?.label ?? `${element.toUpperCase()} Burst`,
    elementId: element,
    baseHitDamage: resolvedElement.baseHitDamage,
    statusPayloads: resolvedElement.statusPayloads,
    elementVisualData: {
      elementId: element,
      primaryColor: resolvedElement.primaryColor || hexColor,
      secondaryColor: resolvedElement.secondaryColor,
      particleVfxKey: resolvedElement.particleVfxKey,
    },
  };

  const form = resolveGlyphForm(glyph);
  const position = resolveGlyphPosition(glyph, activationState, form);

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

function extractPrimaryTargetCoords(targets: any): { x: number; y: number } | null {
  const first = Array.isArray(targets) ? targets[0] : targets;
  if (!first) return null;
  const tx = typeof first.isoX === 'number' ? first.isoX : typeof first.x === 'number' ? first.x : null;
  const ty =
    typeof first.isoY === 'number'
      ? first.isoY - tilesToPx(0.65)
      : typeof first.y === 'number'
      ? first.y - tilesToPx(0.65)
      : null;
  if (tx === null || ty === null) return null;
  return { x: tx, y: ty };
}

/**
 * Resolves the canonical 2D direction angle (radians, 0 = East) for a glyph activation
 * by combining parchment state ('held' aim vs 'placed' surface), cardinal direction slots
 * in `composition.directions`, and scene target coordinates.
 */
export function resolvePhenomenonDirectionAngleRad(
  glyph: WorkshopGlyphItem | InEngineGameplayGlyph,
  params: ActivationParams,
  form: FormSigilData,
  position: PositionSigilData
): number {
  const composition = ('composition' in glyph ? glyph.composition : undefined) as GlyphComposition | undefined;
  const dirs = composition?.directions;
  const hasTop = Boolean(dirs?.top);
  const hasBottom = Boolean(dirs?.bottom);
  const hasLeft = Boolean(dirs?.left);
  const hasRight = Boolean(dirs?.right);

  const cardX = (hasRight ? 1 : 0) - (hasLeft ? 1 : 0);
  const cardY = (hasBottom ? 1 : 0) - (hasTop ? 1 : 0);
  const hasNetCardinal = Math.hypot(cardX, cardY) > 1e-3;

  if (params.state === 'held') {
    const dx = params.target.x - params.origin.x;
    const dy = params.target.y - params.origin.y;
    if (form.shapeType === 'WALL') {
      return Math.abs(dx) < 1e-3 ? getDefaultProjectileAngleRad() : dx >= 0 ? 0 : Math.PI;
    }
    if (Math.hypot(dx, dy) > 1e-3) {
      return Math.atan2(dy, dx);
    }
    if (hasNetCardinal) {
      return Math.atan2(cardY, cardX);
    }
    return getDefaultProjectileAngleRad();
  }

  // Placed parchment state
  const facingDir: CardinalDirection = params.direction || 'north';
  if (position.behaviorType === 'LINEAR_PROJECTILE') {
    if (form.shapeType === 'WALL') {
      if (cardX !== 0) return cardX > 0 ? 0 : Math.PI;
      return params.isFacingLeft ? Math.PI : 0;
    }
    const targetCandidate = extractPrimaryTargetCoords(params.targets ?? (params.scene as any).dummy);
    if (targetCandidate) {
      const tdx = targetCandidate.x - params.origin.x;
      const tdy = targetCandidate.y - params.origin.y;
      if (Math.hypot(tdx, tdy) > 1e-3) {
        return Math.atan2(tdy, tdx);
      }
    }
    if (hasNetCardinal) {
      // Prevent firing straight down into a ground surface
      const safeY = facingDir === 'north' && cardY > 0 && cardX === 0 ? -cardY : cardY;
      return Math.atan2(safeY, cardX);
    }
    return cardinalToAngleRad(facingDir);
  }

  // Placed + STATIONARY: oriented by glyph cardinal direction slots or parchment surface normal
  if (hasNetCardinal) {
    const safeY = facingDir === 'north' && cardY > 0 && cardX === 0 ? -cardY : cardY;
    return Math.atan2(safeY, cardX);
  }
  if (hasLeft && hasRight && !hasTop && !hasBottom) {
    return params.isFacingLeft ? Math.PI : 0;
  }
  return cardinalToAngleRad(facingDir);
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

  // Both projectiles and stationary phenomena originate directly from the parchment (`params.origin`),
  // except WALL shapes which anchor their base to `walkingSurfaceY` when available.
  let spawnX = params.origin.x;
  let spawnY = params.origin.y;

  if (form.shapeType === 'WALL') {
    if (typeof scene.walkingSurfaceY === 'number') {
      spawnY = scene.walkingSurfaceY;
    }
    spawnGroundActivationRing(scene, spawnX, spawnY, color);
  } else if (state === 'placed') {
    const facingDir: CardinalDirection = params.direction || 'north';
    if (position.behaviorType === 'STATIONARY') {
      if (form.shapeType === 'RING_VORTEX') {
        // Offset vortex center slightly along its resolved direction so its narrow base sits right on the parchment
        spawnX += dirVec.x * tilesToPx(0.55);
        spawnY += dirVec.y * tilesToPx(0.55);
      } else if (facingDir === 'north') {
        spawnY -= tilesToPx(0.24);
      } else if (facingDir === 'south') {
        spawnY += tilesToPx(0.24);
      } else if (facingDir === 'east') {
        spawnX += tilesToPx(0.3);
      } else if (facingDir === 'west') {
        spawnX -= tilesToPx(0.3);
      }
    } else {
      // Projectile launching from a placed parchment: clear the surface so horizontal trajectories don't clip the floor
      if (facingDir === 'north') {
        spawnY -= form.shapeType === 'RING_VORTEX' ? tilesToPx(0.62) : tilesToPx(0.32);
      } else if (facingDir === 'south') {
        spawnY += tilesToPx(0.32);
      } else if (facingDir === 'east') {
        spawnX += tilesToPx(0.35);
      } else if (facingDir === 'west') {
        spawnX -= tilesToPx(0.35);
      }
    }
    spawnGroundActivationRing(scene, params.origin.x, params.origin.y, color);
  } else {
    // Held parchment activation ('held'): spawns directly at the parchment (`params.origin`)
    if (position.behaviorType === 'STATIONARY' && form.shapeType === 'RING_VORTEX') {
      spawnX += dirVec.x * tilesToPx(0.55);
      spawnY += dirVec.y * tilesToPx(0.55);
    }
    spawnCastFlash(scene, params.origin.x, params.origin.y, color);
  }

  const phenomenon = assemblePhenomenonFromGlyph(
    glyph,
    { x: spawnX, y: spawnY },
    dirVec,
    element,
    color,
    state
  );

  const isStationary = phenomenon.movementState.type === 'STATIONARY';
  const speedTiles =
    phenomenon.movementState.type === 'LINEAR_PROJECTILE'
      ? phenomenon.movementState.speedTiles ?? 7.5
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
