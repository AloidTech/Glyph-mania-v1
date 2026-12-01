// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared

import type { FormType } from './glyph_types.ts';

export type EffectCategory = 'DOT' | 'STAT_MOD';
export type StatTarget = 'SPEED' | 'ARMOR' | 'POISE' | 'HEALTH_MAX';
export type ModifierType = 'FLAT' | 'PERCENT_MULT';

/**
 * Extensible attribute system: each attribute is a discriminated-union member keyed by `type`.
 * Add a new attribute by adding a member here + a handler in StatusEffectManager / DamageEngine.
 */
export type PushPullOrigin = 'PHENO_CENTER' | 'ACTIVATION_CENTER';

/** Fraction (0..1) of the target's effective armor ignored by this effect's damage. */
export interface BypassArmorAttribute {
  type: 'BYPASS_ARMOR';
  fraction: number;
}

/** Pushes targets away from / pulls them toward an origin at a constant strength. */
export interface PushPullAttribute {
  type: 'PUSH_PULL';
  mode: 'PUSH' | 'PULL';
  origin: PushPullOrigin;
  /** Strength in Tile Units per second */
  strengthTilesPerSec: number;
}

export type EffectAttribute = BypassArmorAttribute | PushPullAttribute;

export interface Vec2 {
  x: number;
  y: number;
}

/** Live positions (px) an effect's attributes can reference. Shared by reference so PHENO_CENTER stays current. */
export interface EffectOriginContext {
  phenoCenter: Vec2;
  activationCenter: Vec2;
}

export interface EffectDefinition {
  id: string;                      // e.g. 'BURNING', 'SLOW', 'MELT_ARMOR'
  attributes?: EffectAttribute[];
  label: string;                   // 'Burning', 'Slow'
  category: EffectCategory;        // 'DOT' | 'STAT_MOD'
  targetStat?: StatTarget | null;
  modifierType?: ModifierType | null;
  defaultMagnitude?: number | null;
  baseTickDamage?: number | null;
  defaultIntervalTicks: number;
  defaultDurationTicks: number;
  description?: string;
  createdAt?: string;
}

export interface ElementVisualData {
  elementId: string;
  primaryColor: string;
  secondaryColor: string;
  particleVfxKey: string;
}

export interface StatusEffectPayload {
  effectType: string;
  tickDamage: number;
  intervalTicks: number;
  durationTicks: number;
  magnitude?: number | null;
  attributes?: EffectAttribute[];
  originContext?: EffectOriginContext;
}

export interface ActiveStatusEffect extends StatusEffectPayload {
  remainingTicks: number;
  ticksSinceLastTrigger: number;
}

export interface EntityStats {
  // Health
  currentHp: number;
  maxHp: number;

  // Poise / Stability
  currentPoise: number;
  maxPoise: number;
  isStaggered: boolean;

  // Armor & Speed
  armor: number;                   // Base flat armor
  effectiveArmor: number;          // Computed after STAT_MOD effects
  baseSpeed: number;               // Tile units per ms
  effectiveSpeed: number;          // Computed after STAT_MOD effects
  speedMultiplier: number;         // Multiplier from STAT_MOD effects (1.0 = 100%)

  // Special State Booleans
  isInvincible: boolean;           // Takes 0 damage / immune
  isInvisible: boolean;            // Alpha rendering / untargetable
  isDead: boolean;

  // Active status effects payload buffer
  activeEffects: ActiveStatusEffect[];
}

export interface DamageResult {
  damageDealt: number;
  isImmune: boolean;
  isDead: boolean;
  poiseBroken: boolean;
}

export interface CombatEntity {
  /** World position X in continuous Tile Units (TU) */
  tileX?: number;
  /** World position Y in continuous Tile Units (TU) */
  tileY?: number;
  /** Collision / interaction radius in Tile Units (TU). 1 TU = 96px */
  radiusTiles?: number;
  isoX: number;
  isoY: number;
  radius: number;
  stats: EntityStats;
  takeDamage(amount: number, elementId?: string): DamageResult;
  attachStatusEffect(payload: StatusEffectPayload): void;
  /** Displace the entity by a velocity (px/s) held for dtSec (used by PUSH_PULL). */
  applyForce?(vxPx: number, vyPx: number, dtSec: number): void;
  flashOnHit?(color?: number): void;
  onStagger?(): void;
  onDeath?(): void;
}

export interface MovementStateStationary {
  type: 'STATIONARY';
  anchorPoint: { x: number; y: number; z: number };
  /** Resolved facing unit vector from the phenomenon direction system (defaults to East +X). */
  directionVector?: { x: number; y: number; z: number };
}

export interface MovementStateLinearProjectile {
  type: 'LINEAR_PROJECTILE';
  speed: number;
  /** Projectile speed in logical Tile Units per second (TU/s) */
  speedTiles?: number;
  /** Initial launch speed in TU/s */
  initialSpeedTiles?: number;
  /** Acceleration rate in TU/s^2 */
  accelerationTilesPerSec2?: number;
  /** Maximum cruise speed in TU/s */
  maxSpeedTiles?: number;
  /** Current scalar speed in TU/s */
  currentSpeedTiles?: number;
  directionVector: { x: number; y: number; z: number };
}

export type MovementState = MovementStateStationary | MovementStateLinearProjectile;

export interface ShapeConfiguration {
  shapeType: 'SPHERE' | 'RING_VORTEX' | 'LANCE_RAY' | 'WALL';
  formType?: FormType;
  radius: number;
  /** Effect / collision radius in Tile Units (TU). 1 TU = 96px */
  radiusTiles?: number;
  penetrationCount: number;
}

export interface IPhenomenonBlueprint {
  name: string;
  movement: MovementState;
  shape: ShapeConfiguration;
  baseHitDamage: number;
  statusPayloads: StatusEffectPayload[];
  visual: ElementVisualData;
  lifetimeTicks: number;
}

export interface EffectorData {
  sigilId: string;
  label: string;
  elementId: string;
  baseHitDamage: number;
  baseInitialSpeedTiles?: number;
  baseAccelerationTilesPerSec2?: number;
  baseMaxSpeedTiles?: number;
  statusPayloads: StatusEffectPayload[];
  elementVisualData: ElementVisualData;
}

export interface FormSigilData {
  sigilId: string;
  label: string;
  shapeType: 'SPHERE' | 'RING_VORTEX' | 'LANCE_RAY' | 'WALL';
  formType?: FormType;
  radiusMeters: number;
  /** Effect radius in Tile Units (TU) */
  radiusTiles?: number;
  penetrationCount: number;
  hitDamageMultiplier?: number;
  tickDamageMultiplier?: number;
  intervalMultiplier?: number;
  durationMultiplier?: number;
  initialSpeedMultiplier?: number;
  accelerationMultiplier?: number;
  maxSpeedMultiplier?: number;
  baseLifetimeSeconds?: number;
}

export interface PositionSigilData {
  sigilId: string;
  label: string;
  behaviorType: 'STATIONARY' | 'LINEAR_PROJECTILE';
  projectileSpeed?: number;
  /** Projectile speed in Tile Units per second (TU/s) */
  projectileSpeedTiles?: number;
  initialSpeedTiles?: number;
  accelerationTilesPerSec2?: number;
  maxSpeedTiles?: number;
}
