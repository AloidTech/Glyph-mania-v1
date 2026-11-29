/**
 * @file projectile_config.ts
 * @description Canonical default phenomenon/projectile orientation & direction helpers.
 * All directional phenomenon spritesheets (Spheres with motion trails, Horizontal Ring Vortices,
 * Lance Rays, Surging Walls) are authored facing DEFAULT_PROJECTILE_DIRECTION ('east', 0 radians)
 * so runtime rotation and mirroring stay consistent across both projectile and stationary spawns.
 */

export type ProjectileCardinalDirection = 'east' | 'west' | 'north' | 'south';

export const DEFAULT_PROJECTILE_DIRECTION: ProjectileCardinalDirection = 'east';

export const PROJECTILE_DIRECTION_RADIANS: Record<ProjectileCardinalDirection, number> = {
  east: 0,
  south: Math.PI / 2,
  west: Math.PI,
  north: -Math.PI / 2,
};

/** Returns the default projectile heading angle in radians. */
export function getDefaultProjectileAngleRad(): number {
  return PROJECTILE_DIRECTION_RADIANS[DEFAULT_PROJECTILE_DIRECTION];
}

/** Returns a unit 3D direction vector aligned with DEFAULT_PROJECTILE_DIRECTION. */
export function getDefaultProjectileVector(): { x: number; y: number; z: number } {
  const rad = getDefaultProjectileAngleRad();
  return {
    x: Math.round(Math.cos(rad) * 1000) / 1000,
    y: Math.round(Math.sin(rad) * 1000) / 1000,
    z: 0,
  };
}
