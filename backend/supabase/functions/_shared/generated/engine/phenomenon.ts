// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared

import { GAME_TICK_CONFIG } from './tick_engine.ts';
import { tilesToPx } from '../config/tile_config.ts';
import { getDefaultProjectileVector } from '../config/projectile_config.ts';
import { IPhenomenonBlueprint, CombatEntity, EffectOriginContext, StatusEffectPayload } from '../types/phenomenon_types.ts';
import { CollisionSystem } from './collision_system.ts';

let nextPhenomenonInstanceSeq = 1;

export abstract class BasePhenomenon {
  public readonly instanceId: string;
  public blueprint: IPhenomenonBlueprint;
  public currentPosition: { x: number; y: number; z: number };
  public directionVector: { x: number; y: number; z: number };
  public movementState: IPhenomenonBlueprint['movement'];
  public elapsedTicks: number;
  public remainingLifetimeTicks: number;
  public penetrationRemaining: number;
  public isDestroyed: boolean;
  /** PHENO_CENTER follows currentPosition (live reference); ACTIVATION_CENTER is frozen at spawn. */
  public readonly originContext: EffectOriginContext;

  constructor(blueprint: IPhenomenonBlueprint, startPosition: { x: number; y: number; z: number }) {
    this.instanceId = `pheno_${nextPhenomenonInstanceSeq++}`;
    this.blueprint = blueprint;
    this.currentPosition = { ...startPosition };
    this.originContext = {
      phenoCenter: this.currentPosition,
      activationCenter: { x: startPosition.x, y: startPosition.y },
    };
    this.movementState = blueprint.movement;
    const rawDir = blueprint.movement.directionVector ?? getDefaultProjectileVector();
    const mag = Math.hypot(rawDir.x, rawDir.y, rawDir.z);
    this.directionVector =
      mag > 1e-5
        ? { x: rawDir.x / mag, y: rawDir.y / mag, z: rawDir.z / mag }
        : getDefaultProjectileVector();
    this.elapsedTicks = 0;
    this.remainingLifetimeTicks = blueprint.lifetimeTicks;
    this.penetrationRemaining = blueprint.shape.penetrationCount;
    this.isDestroyed = false;

    // Register with Collision System
    CollisionSystem.registerPhenomenon(this);
  }

  /** Facing angle in radians in 2D world space (0 = East, -PI/2 = North). */
  public getDirectionAngleRad(): number {
    return Math.atan2(this.directionVector.y, this.directionVector.x);
  }

  /**
   * Returns discrete 10Hz ticks required between repeat hits on the same CombatEntity.
   * Subclasses override this for rapid multi-hit vortices vs single-impact projectiles.
   */
  public getHitCooldownTicks(): number {
    return this.movementState.type === 'STATIONARY' ? 5 : 999;
  }

  public tick(): void {
    if (this.isDestroyed) return;

    this.elapsedTicks++;
    this.remainingLifetimeTicks--;

    if (this.remainingLifetimeTicks <= 0) {
      this.dissipate();
      return;
    }

    this.updateMovement();
    this.onTickPeriodic();
  }

  protected abstract updateMovement(): void;
  protected abstract onTickPeriodic(): void;

  /** Blueprint payloads with this phenomenon's live origin context attached. */
  public getStatusPayloads(): StatusEffectPayload[] {
    return this.blueprint.statusPayloads.map((p) => ({ ...p, originContext: this.originContext }));
  }

  public handleEntityOverlap(target: CombatEntity, damageMultiplier: number = 1.0): void {
    if (this.isDestroyed) return;

    const finalDamage = Math.max(1, Math.round(this.blueprint.baseHitDamage * damageMultiplier));
    target.takeDamage(finalDamage, this.blueprint.visual.elementId);

    for (const payload of this.getStatusPayloads()) {
      target.attachStatusEffect(payload);
    }

    if (this.penetrationRemaining > 0) {
      this.penetrationRemaining--;
      if (this.penetrationRemaining <= 0) {
        this.dissipate();
      }
    }
  }

  public dissipate(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;
    CollisionSystem.unregisterPhenomenon(this);
    this.onDissipate();
  }

  protected onDissipate(): void {
    // Override for specific destruction logic (e.g., spawn particles)
  }
}

// ============================================================================
// BASE BEHAVIOR BRANCHES: STATIONARY VS PROJECTILE
// ============================================================================

export class StationaryZonePhenomenon extends BasePhenomenon {
  public override getHitCooldownTicks(): number {
    return 5; // Pulses every 0.5s @ 10Hz
  }

  protected updateMovement(): void {
    // Stationary, anchored at cast origin or target
  }

  protected onTickPeriodic(): void {
    // Periodic pulse / zone presence tick
  }
}

export class ProjectilePhenomenon extends BasePhenomenon {
  protected updateMovement(): void {
    if (this.movementState.type === 'LINEAR_PROJECTILE') {
      const dt = GAME_TICK_CONFIG.TICK_DELTA_SEC;
      let speedPxPerSec: number;

      if (
        this.movementState.maxSpeedTiles !== undefined &&
        this.movementState.accelerationTilesPerSec2 !== undefined
      ) {
        const cur =
          this.movementState.currentSpeedTiles ??
          this.movementState.initialSpeedTiles ??
          this.movementState.speedTiles ??
          0;
        const next = Math.min(
          this.movementState.maxSpeedTiles,
          cur + this.movementState.accelerationTilesPerSec2 * dt
        );
        this.movementState.currentSpeedTiles = next;
        this.movementState.speedTiles = next;
        speedPxPerSec = tilesToPx(next);
        this.movementState.speed = speedPxPerSec;
      } else {
        speedPxPerSec =
          this.movementState.speedTiles !== undefined
            ? tilesToPx(this.movementState.speedTiles)
            : this.movementState.speed;
      }

      const speedPerTick = speedPxPerSec * dt;
      const dir = this.movementState.directionVector;

      this.currentPosition.x += dir.x * speedPerTick;
      this.currentPosition.y += dir.y * speedPerTick;
      this.currentPosition.z += dir.z * speedPerTick;
    }
  }

  protected onTickPeriodic(): void {
    // Projectile specific tick logic
  }
}

// ============================================================================
// SHAPE SUBCLASSES — PROJECTILE VARIANTS (SPHERE / VORTEX / SPEAR)
// ============================================================================

/**
 * Standard moving elemental sphere/orb projectile (`SPHERE` + `LINEAR_PROJECTILE`).
 * Single-impact detonation per penetration count.
 */
export class SphereProjectilePhenomenon extends ProjectilePhenomenon {
  public readonly shapeKind = 'SPHERE' as const;

  public override getHitCooldownTicks(): number {
    return 999; // Hits once per target
  }
}

/**
 * Traveling swirling cyclone / maelstrom ring (`RING_VORTEX` + `LINEAR_PROJECTILE`).
 * Slices repeatedly through overlapping enemies every 4 ticks (0.4s) while spinning.
 */
export class VortexProjectilePhenomenon extends ProjectilePhenomenon {
  public readonly shapeKind = 'RING_VORTEX' as const;
  public rotationAngleRad: number = 0;

  public override getHitCooldownTicks(): number {
    return 4; // Multi-hit pulse every 0.4s @ 10Hz
  }

  protected override onTickPeriodic(): void {
    this.rotationAngleRad = (this.rotationAngleRad + Math.PI / 4) % (Math.PI * 2);
  }
}

/**
 * High-velocity piercing elemental spear / lance (`LANCE_RAY` + `LINEAR_PROJECTILE`).
 * Pierces multiple targets with bonus initial kinetic impact (+15% on first strike).
 */
export class SpearProjectilePhenomenon extends ProjectilePhenomenon {
  public readonly shapeKind = 'LANCE_RAY' as const;
  private hasStruckFirstTarget: boolean = false;

  public override getHitCooldownTicks(): number {
    return 999; // Pierces each target cleanly once without multi-hit stall
  }

  public override handleEntityOverlap(target: CombatEntity): void {
    const bonusMult = this.hasStruckFirstTarget ? 1.0 : 1.15;
    this.hasStruckFirstTarget = true;
    super.handleEntityOverlap(target, bonusMult);
  }
}

/**
 * Erupting surging elemental rampart wave (`WALL` + `LINEAR_PROJECTILE`).
 * Sweeps horizontally across the arena dealing periodic barrier impacts (0.5s cooldown).
 */
export class WallProjectilePhenomenon extends ProjectilePhenomenon {
  public readonly shapeKind = 'WALL' as const;

  public override getHitCooldownTicks(): number {
    return 5; // Sweeping multi-hit wave pulses every 0.5s @ 10Hz
  }
}

export { SpearProjectilePhenomenon as LanceRayProjectilePhenomenon };

// ============================================================================
// SHAPE SUBCLASSES — STATIONARY VARIANTS (SPHERE / VORTEX / SPEAR-WALL)
// ============================================================================

/**
 * Condensed hovering orb mine / stationary beacon (`SPHERE` + `STATIONARY`).
 * Pulses damage every 0.5s (5 ticks) to targets within its orb radius.
 */
export class SphereStationaryPhenomenon extends StationaryZonePhenomenon {
  public readonly shapeKind = 'SPHERE' as const;

  public override getHitCooldownTicks(): number {
    return 5;
  }
}

/**
 * Anchored whirling AoE vortex hazard (`RING_VORTEX` + `STATIONARY`).
 * Emits rapid 0.4s (4-tick) rotational pulses across a wide zone.
 */
export class VortexStationaryPhenomenon extends StationaryZonePhenomenon {
  public readonly shapeKind = 'RING_VORTEX' as const;
  public rotationAngleRad: number = 0;

  public override getHitCooldownTicks(): number {
    return 4;
  }

  protected override onTickPeriodic(): void {
    this.rotationAngleRad = (this.rotationAngleRad + Math.PI / 3) % (Math.PI * 2);
  }
}

/**
 * Stationary anchored lance/pylon turret (`LANCE_RAY` + `STATIONARY`).
 * Emits sustained directional contact pulses every 0.5s.
 */
export class SpearStationaryPhenomenon extends StationaryZonePhenomenon {
  public readonly shapeKind = 'LANCE_RAY' as const;

  public override getHitCooldownTicks(): number {
    return 5;
  }
}

/**
 * Erupting stationary elemental wall / barrier spire (`WALL` + `STATIONARY`).
 * High durability obstacle dealing periodic contact damage every 0.5s.
 */
export class WallStationaryPhenomenon extends StationaryZonePhenomenon {
  public readonly shapeKind = 'WALL' as const;

  public override getHitCooldownTicks(): number {
    return 5;
  }
}

export {
  SpearStationaryPhenomenon as LanceRayStationaryPhenomenon,
};
