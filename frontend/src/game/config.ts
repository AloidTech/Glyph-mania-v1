import Phaser from 'phaser';
import { MainMenuScene } from './scenes/MainMenuScene';
import { GameScene } from './scenes/WorkShopScene';
import { TestingGroundSideScene } from './scenes/TestingGroundSideScene';

export { TILE_CONFIG, tilesToPx, tilesToPxFloat, pxToTiles } from './config/tile_config';
export {
  DEFAULT_PROJECTILE_DIRECTION,
  PROJECTILE_DIRECTION_RADIANS,
  getDefaultProjectileAngleRad,
  getDefaultProjectileVector,
} from './config/projectile_config';

export const createPhaserGame = (parentContainerId: string) => {
  const initialW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const initialH = typeof window !== 'undefined' ? window.innerHeight : 720;

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: parentContainerId,
    width: initialW,
    height: initialH,
    transparent: true,
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false,
      },
    },
    scene: [MainMenuScene, GameScene, TestingGroundSideScene],
    fps: {
      target: 60,
    },
  };

  return new Phaser.Game(config);
};

