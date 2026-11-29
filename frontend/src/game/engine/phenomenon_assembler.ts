import { secondsToTicks } from './tick_engine';
import { tilesToPx } from '../config/tile_config';
import { getDefaultProjectileVector } from '../config/projectile_config';
import {
  BasePhenomenon,
  SphereProjectilePhenomenon,
  VortexProjectilePhenomenon,
  SpearProjectilePhenomenon,
  WallProjectilePhenomenon,
  SphereStationaryPhenomenon,
  VortexStationaryPhenomenon,
  SpearStationaryPhenomenon,
  WallStationaryPhenomenon,
} from './phenomenon';
import {
  EffectorData,
  FormSigilData,
  PositionSigilData,
  IPhenomenonBlueprint,
  MovementState,
} from '../../types/phenomenon_types';

export class PhenomenonAssembler {
  /**
   * Assembles a concrete Shape × Behavior Phenomenon subclass based on Effector, Form, and Position sigils.
   */
  public static assemble(
    effector: EffectorData,
    form: FormSigilData,
    position: PositionSigilData,
    spawnOrigin: { x: number; y: number; z: number },
    targetAimVector?: { x: number; y: number; z: number }
  ): BasePhenomenon {
    const fallbackVec = getDefaultProjectileVector();
    const rawVec = targetAimVector || fallbackVec;
    const vecMag = Math.hypot(rawVec.x, rawVec.y, rawVec.z);
    const normalizedDir =
      vecMag > 1e-5
        ? { x: rawVec.x / vecMag, y: rawVec.y / vecMag, z: rawVec.z / vecMag }
        : fallbackVec;

    let movement: MovementState;
    if (position.behaviorType === 'STATIONARY') {
      movement = {
        type: 'STATIONARY',
        anchorPoint: { ...spawnOrigin },
        directionVector: normalizedDir,
      };
    } else {
      const speedTiles = position.projectileSpeedTiles ?? position.projectileSpeed ?? 7.5;
      movement = {
        type: 'LINEAR_PROJECTILE',
        speed: tilesToPx(speedTiles),
        speedTiles,
        directionVector: normalizedDir,
      };
    }

    const hitDamage = Math.round(effector.baseHitDamage * (form.hitDamageMultiplier ?? 1.0));

    const scaledStatusPayloads = effector.statusPayloads.map((payload) => ({
      effectType: payload.effectType,
      tickDamage: Math.round(payload.tickDamage * (form.tickDamageMultiplier ?? 1.0)),
      intervalTicks: Math.max(1, Math.round(payload.intervalTicks * (form.intervalMultiplier ?? 1.0))),
      durationTicks: Math.max(1, Math.round(payload.durationTicks * (form.durationMultiplier ?? 1.0))),
      magnitude: payload.magnitude,
      attributes: payload.attributes,
    }));

    const lifetimeSeconds = form.baseLifetimeSeconds ?? 5.0;
    const lifetimeTicks = secondsToTicks(lifetimeSeconds);

    const radiusTiles = form.radiusTiles ?? form.radiusMeters ?? 0.5;
    const radiusPx = tilesToPx(radiusTiles);

    const blueprint: IPhenomenonBlueprint = {
      name: `${effector.label} ${form.label} ${position.label}`,
      movement,
      shape: {
        shapeType: form.shapeType,
        formType: form.formType,
        radius: radiusPx,
        radiusTiles,
        penetrationCount: form.penetrationCount,
      },
      baseHitDamage: hitDamage,
      statusPayloads: scaledStatusPayloads,
      visual: effector.elementVisualData,
      lifetimeTicks,
    };

    if (position.behaviorType === 'STATIONARY') {
      switch (form.shapeType) {
        case 'RING_VORTEX':
          return new VortexStationaryPhenomenon(blueprint, spawnOrigin);
        case 'LANCE_RAY':
          return new SpearStationaryPhenomenon(blueprint, spawnOrigin);
        case 'WALL':
          return new WallStationaryPhenomenon(blueprint, spawnOrigin);
        case 'SPHERE':
        default:
          return new SphereStationaryPhenomenon(blueprint, spawnOrigin);
      }
    } else {
      switch (form.shapeType) {
        case 'RING_VORTEX':
          return new VortexProjectilePhenomenon(blueprint, spawnOrigin);
        case 'LANCE_RAY':
          return new SpearProjectilePhenomenon(blueprint, spawnOrigin);
        case 'WALL':
          return new WallProjectilePhenomenon(blueprint, spawnOrigin);
        case 'SPHERE':
        default:
          return new SphereProjectilePhenomenon(blueprint, spawnOrigin);
      }
    }
  }
}
