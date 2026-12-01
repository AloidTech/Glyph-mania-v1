// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared

/**
 * @file tile_config.ts
 * @description Single source of truth separating logical game measurements (Tile Units, TU)
 * from display/canvas pixels across scenes, entities, collisions, and spell phenomena.
 *
 * Standard Scale: 1 Tile Unit (TU) = 96 px (matching the dungeon masonry platform slab width).
 */

export const TILE_CONFIG = {
  /** Base pixels per 1 logical Tile Unit (TU) */
  TILE_SIZE_PX: 96,

  /** Floor visual platform slab height: 128px = 4/3 TU */
  FLOOR_HEIGHT_TILES: 128 / 96,

  /** Minimum scrollable side-view arena dimensions in Tile Units */
  ARENA_WIDTH_TILES: 20,      // 20 TU = 1920 px minimum width
  ARENA_MIN_HEIGHT_TILES: 8,  // 8 TU = 768 px minimum height

  /** Default side-view camera zoom for closer action framing without black margins */
  DEFAULT_CAMERA_ZOOM: 1.35,

  /** Player movement & jump physics expressed in Tile Units per second / second^2 */
  PLAYER_SPEED_TILES: 2.5,          // 240 px/s
  PLAYER_JUMP_VELOCITY_TILES: 5.0,  // 480 px/s
  GRAVITY_Y_TILES: 8.5,             // 816 px/s^2

  /** Glyph placement, pickup, selection & activation distances in Tile Units */
  GLYPH_PLACE_OFFSET_TILES: 0.5,       // 48 px in front of feet
  GLYPH_PICKUP_RANGE_X_TILES: 1.0,     // 96 px horizontal reach
  GLYPH_PICKUP_RANGE_Y_TILES: 0.67,    // ~64 px vertical reach
  GLYPH_ACTIVATION_RANGE_TILES: 0.75,  // 72 px click-activation reach
  GLYPH_CLICK_RADIUS_TILES: 0.5,       // 48 px pointer hit radius

  /** Combat dummy logical dimensions in Tile Units */
  DUMMY_RADIUS_TILES: 0.35,    // ~34 px collision radius
  DUMMY_HITBOX_W_TILES: 0.67,  // ~64 px body width
  DUMMY_HITBOX_H_TILES: 1.46,  // ~140 px body height
} as const;

/**
 * Converts logical Tile Units (TU) into rounded canvas pixels.
 */
export function tilesToPx(tiles: number): number {
  return Math.round(tiles * TILE_CONFIG.TILE_SIZE_PX);
}

/**
 * Converts logical Tile Units (TU) into unrounded floating-point canvas pixels (for continuous motion).
 */
export function tilesToPxFloat(tiles: number): number {
  return tiles * TILE_CONFIG.TILE_SIZE_PX;
}

/**
 * Converts canvas pixels back into continuous logical Tile Units (TU).
 */
export function pxToTiles(px: number): number {
  return px / TILE_CONFIG.TILE_SIZE_PX;
}
