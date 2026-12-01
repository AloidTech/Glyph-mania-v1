/**
 * @file assetPaths.ts
 * @description Centralized typed asset path registry for character spritesheets,
 * phenomenon VFX animations, items, UI assets, and backgrounds.
 */

export const CHARACTER_SPRITES = {
  ALEX: {
    DIRECTIONAL_IDLE: '/sprites/characters/alex/alex_directional_spritesheet.png',
    IDLE_ROTATION: '/sprites/characters/alex/alex_idle_rotation_spritesheet.png',
    WALK: '/sprites/characters/alex/alex_walking_spritesheet_v2.png',
    WALK_V1: '/sprites/characters/alex/alex_walking_spritesheet.png',
    JUMP: '/sprites/characters/alex/alex_jumping_spritesheet.png',
    PLACE_GLYPH: '/sprites/characters/alex/alex_place_spritesheet.png',
    ATTACK_AIM: '/sprites/characters/alex/alex_attack_spritesheet.png',
  },
} as const;

export const PHENOMENON_SPRITE_DIR = '/sprites/phenomena';

export type PhenomenonBehaviorVariant = 'stationary' | 'projectile' | 'activation';

/**
 * Resolves the canonical spritesheet PNG path for a phenomenon by element, shape type,
 * and optional behavior variant ('stationary' vs 'projectile').
 */
export function getPhenomenonSpriteSheetPath(
  element: string,
  shapeType: string,
  behavior?: PhenomenonBehaviorVariant
): string {
  const safeElement = element.trim().toLowerCase();
  const safeShape = shapeType.trim().toLowerCase();
  const behaviorSuffix = behavior ? `_${behavior.trim().toLowerCase()}` : '';
  return `${PHENOMENON_SPRITE_DIR}/${safeElement}_${safeShape}${behaviorSuffix}_spritesheet.png`;
}

/**
 * Resolves the companion Phaser JSON config path for a phenomenon spritesheet.
 */
export function getPhenomenonSpriteConfigPath(
  element: string,
  shapeType: string,
  behavior?: PhenomenonBehaviorVariant
): string {
  const safeElement = element.trim().toLowerCase();
  const safeShape = shapeType.trim().toLowerCase();
  const behaviorSuffix = behavior ? `_${behavior.trim().toLowerCase()}` : '';
  return `${PHENOMENON_SPRITE_DIR}/${safeElement}_${safeShape}${behaviorSuffix}_spritesheet_config.json`;
}

export const ITEM_SPRITE_DIR = '/sprites/items';

/**
 * Resolves the sprite PNG path for an item or prop asset.
 */
export function getItemSpritePath(itemId: string): string {
  const cleanId = itemId.trim().toLowerCase().replace(/\.png$/i, '');
  return `${ITEM_SPRITE_DIR}/${cleanId}.png`;
}

export const UI_ASSETS = {
  PARCHMENT: '/assets/parchment.png',
  PARCHMENT_HELD: '/assets/parchment_held.png',
  PLACEHOLDER_GLYPH: '/assets/Scroll_Tile_4.1.png',
} as const;

export const BACKGROUND_ASSETS = {
  DUNGEON_BRICK_GREY: '/backgrounds/Dungeon_brick_wall_grey.png',
} as const;

export const SIGIL_COVER_DIR = '/sigils/covers';

/**
 * Resolves the canonical 256x256 PNG cover art path for a sigil by ID.
 */
export function getSigilCoverPath(sigilId: string): string {
  const cleanId = sigilId.trim().toLowerCase().replace(/\.(png|svg)$/i, '');
  return `${SIGIL_COVER_DIR}/${cleanId}.png`;
}
