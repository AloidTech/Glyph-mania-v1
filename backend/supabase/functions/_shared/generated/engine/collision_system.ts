// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared

/**
 * @file collision_system.ts
 * @description Centralized spatial collision manager.
 * Detects geometric overlaps between active Phenomena and registered CombatEntities,
 * enforces per-entity hit cooldowns (preventing multi-hit frame bugs),
 * manages projectile penetration counts, and routes hits to the DamageEngine.
 */

import type { CombatEntity } from '../types/phenomenon_types.ts';
import { tilesToPx } from '../config/tile_config.ts';
import { BasePhenomenon } from './phenomenon.ts';
import { DamageEngine } from './damage_engine.ts';

interface HitRecord {
  entity: CombatEntity;
  lastHitTick: number;
}

export class CollisionSystem {
  private static entities: CombatEntity[] = [];
  private static phenomena: BasePhenomenon[] = [];
  private static hitHistory: Map<string, HitRecord[]> = new Map(); // phenomenonId -> HitRecord[]

  public static registerEntity(entity: CombatEntity): void {
    if (!this.entities.includes(entity)) {
      this.entities.push(entity);
    }
  }

  public static unregisterEntity(entity: CombatEntity): void {
    this.entities = this.entities.filter((e) => e !== entity);
  }

  public static registerPhenomenon(phenomenon: BasePhenomenon): void {
    if (!this.phenomena.includes(phenomenon)) {
      this.phenomena.push(phenomenon);
    }
  }

  public static unregisterPhenomenon(phenomenon: BasePhenomenon): void {
    this.phenomena = this.phenomena.filter((p) => p !== phenomenon);
    this.hitHistory.delete(phenomenon.instanceId);
  }

  public static clear(): void {
    this.entities = [];
    this.phenomena = [];
    this.hitHistory.clear();
  }

  /**
   * Evaluates spatial circle-circle intersections between all active phenomena and combat entities.
   * Called on every game update / tick.
   */
  public static updateCollisions(currentTick: number): void {
    // Purge destroyed phenomena
    this.phenomena = this.phenomena.filter((p) => !p.isDestroyed);

    for (const pheno of this.phenomena) {
      if (pheno.isDestroyed) continue;

      const phenoId = pheno.instanceId;
      let records = this.hitHistory.get(phenoId);
      if (!records) {
        records = [];
        this.hitHistory.set(phenoId, records);
      }

      for (const entity of this.entities) {
        if (entity.stats.isDead) continue;

        // Check if on hit cooldown for this specific phenomenon
        const hitRec = records.find((r) => r.entity === entity);
        const cooldownTicks = pheno.getHitCooldownTicks();

        if (hitRec && currentTick - hitRec.lastHitTick < cooldownTicks) {
          continue;
        }

        // Shape-aware collision in world pixels from standardized Tile Units
        const entX = entity.isoX ?? (entity.tileX !== undefined ? tilesToPx(entity.tileX) : 0);
        const entY = entity.isoY ?? (entity.tileY !== undefined ? tilesToPx(entity.tileY) : 0);
        const phenoX = pheno.currentPosition.x;
        const phenoY = pheno.currentPosition.y;

        const phenoRadiusPx =
          pheno.blueprint.shape.radiusTiles !== undefined
            ? tilesToPx(pheno.blueprint.shape.radiusTiles)
            : (pheno.blueprint.shape.radius || tilesToPx(0.5));
        const entityRadiusPx =
          entity.radiusTiles !== undefined
            ? tilesToPx(entity.radiusTiles)
            : (entity.radius || tilesToPx(0.35));

        const shapeType = pheno.blueprint.shape.shapeType;
        let isOverlapping = false;

        if (shapeType === 'RING_VORTEX') {
          // Oriented cylindrical vortex tube aligned with pheno.directionVector (horizontal by default)
          const halfTubeLen = Math.max(tilesToPx(0.95), phenoRadiusPx * 0.85);
          const halfTubeRadius = Math.max(tilesToPx(0.55), phenoRadiusPx * 0.5);
          const ux = pheno.directionVector.x;
          const uy = pheno.directionVector.y;
          const relX = entX - phenoX;
          const relY = entY - phenoY;
          const along = relX * ux + relY * uy;
          const perp = -relX * uy + relY * ux;
          const clampedAlong = Math.max(-halfTubeLen, Math.min(halfTubeLen, along));
          const clampedPerp = Math.max(-halfTubeRadius, Math.min(halfTubeRadius, perp));
          const dAlong = along - clampedAlong;
          const dPerp = perp - clampedPerp;
          isOverlapping = dAlong * dAlong + dPerp * dPerp <= entityRadiusPx * entityRadiusPx;
        } else if (shapeType === 'WALL') {
          // Bottom-anchored elemental wall / battering rampart box [phenoY - wallH, phenoY]
          const halfWallW = Math.max(tilesToPx(0.42), phenoRadiusPx * 0.52);
          const wallH = Math.max(tilesToPx(1.85), phenoRadiusPx * 2.15);
          const closestX = Math.max(phenoX - halfWallW, Math.min(entX, phenoX + halfWallW));
          const closestY = Math.max(phenoY - wallH, Math.min(entY, phenoY));
          const cdx = entX - closestX;
          const cdy = entY - closestY;
          isOverlapping = cdx * cdx + cdy * cdy <= entityRadiusPx * entityRadiusPx;
        } else {
          const dx = phenoX - entX;
          const dy = phenoY - entY;
          const hitRadiusPx = phenoRadiusPx + entityRadiusPx;
          isOverlapping = dx * dx + dy * dy <= hitRadiusPx * hitRadiusPx;
        }

        if (isOverlapping) {
          // Record hit
          if (hitRec) {
            hitRec.lastHitTick = currentTick;
          } else {
            records.push({ entity, lastHitTick: currentTick });
          }

          // Process Hit via DamageEngine
          DamageEngine.processHit(
            entity,
            pheno.blueprint.baseHitDamage,
            pheno.blueprint.visual.elementId,
            pheno.getStatusPayloads()
          );

          if (pheno.penetrationRemaining > 0) {
            pheno.penetrationRemaining--;
            if (pheno.penetrationRemaining <= 0) {
              pheno.dissipate();
            }
          }
        }
      }
    }
  }
}
