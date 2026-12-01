/**
 * @file ElementalBallSpell.ts
 * @description Visual & Physics Spell GameObjects rendered for Phenomenon instances:
 * - SphereSpellEntity (Orb / Projectile or Stationary Hover Sphere; binds spritesheets when preloaded)
 * - VortexSpellEntity (Rotating Cyclone / AoE Ring Vortex; multi-hit periodic overlap)
 * - SpearSpellEntity (High-velocity Piercing Lance / Ray oriented along flight angle)
 * - StationaryZoneSpellEntity (Anchored Erupting Wall / Barrier Pillar or Pulse Zone)
 *
 * Uses standardized Tile Units from `tile_config.ts` and routes hits directly through
 * the attached `BasePhenomenon` (DamageEngine + StatusEffectManager + penetration).
 */

import Phaser from 'phaser';
import { tilesToPx } from '../config/tile_config';
import { getDefaultProjectileAngleRad } from '../config/projectile_config';
import type { BasePhenomenon } from '../engine/phenomenon';
import type { CombatEntity } from '../../types/phenomenon_types';

export interface ElementalBallSpellConfig {
  x: number;
  y: number;
  element: string;
  color: number;
  vx: number;
  vy: number;
  floorGroup?: Phaser.Physics.Arcade.StaticGroup;
  lifespan?: number;
  radius?: number;
  targets?: Phaser.GameObjects.GameObject | Phaser.GameObjects.GameObject[] | Phaser.Physics.Arcade.Group | any;
  phenomenon?: BasePhenomenon;
  onHitEntity?: (target: any) => void;
}

interface ElementVisualConfig {
  ballColor: number;
  auraColor: number;
  auraAlpha: number;
  coreColor: number;
  coreAlpha: number;
  particleTint: number;
  particleScale: { start: number; end: number };
  particleSpeed: number;
  particleLifespan: number;
  particleFrequency: number;
  burstCount: number;
  burstScale: { start: number; end: number };
}

function getElementVisuals(element: string, baseColor: number): ElementVisualConfig {
  const norm = (element || '').toLowerCase();

  if (norm === 'earth') {
    return {
      ballColor: 0x784421,
      auraColor: 0x8b5a2b,
      auraAlpha: 0.35,
      coreColor: 0xa0673b,
      coreAlpha: 0.85,
      particleTint: 0x784421,
      particleScale: { start: 0.22, end: 0 },
      particleSpeed: 24,
      particleLifespan: 180,
      particleFrequency: 55,
      burstCount: 8,
      burstScale: { start: 0.28, end: 0 },
    };
  }

  if (norm === 'air' || norm === 'wind') {
    return {
      ballColor: 0xcfe9ff,
      auraColor: 0xe0f2fe,
      auraAlpha: 0.55,
      coreColor: 0xffffff,
      coreAlpha: 0.95,
      particleTint: 0xe0e3e5,
      particleScale: { start: 0.45, end: 0 },
      particleSpeed: 52,
      particleLifespan: 280,
      particleFrequency: 20,
      burstCount: 14,
      burstScale: { start: 0.5, end: 0 },
    };
  }

  if (norm === 'water') {
    return {
      ballColor: 0x0077be,
      auraColor: 0x0066aa,
      auraAlpha: 0.5,
      coreColor: 0x38bdf8,
      coreAlpha: 0.9,
      particleTint: 0x0077be,
      particleScale: { start: 0.45, end: 0 },
      particleSpeed: 40,
      particleLifespan: 260,
      particleFrequency: 22,
      burstCount: 12,
      burstScale: { start: 0.55, end: 0 },
    };
  }

  return {
    ballColor: baseColor || 0xef4444,
    auraColor: 0xf97316,
    auraAlpha: 0.45,
    coreColor: 0xffeedd,
    coreAlpha: 0.9,
    particleTint: baseColor || 0xef4444,
    particleScale: { start: 0.5, end: 0 },
    particleSpeed: 42,
    particleLifespan: 260,
    particleFrequency: 20,
    burstCount: 12,
    burstScale: { start: 0.6, end: 0 },
  };
}

export class ElementalBallSpell extends Phaser.GameObjects.Container {
  public readonly element: string;
  public readonly color: number;
  public readonly phenomenon?: BasePhenomenon;
  protected visuals: ElementVisualConfig;
  private particles?: Phaser.GameObjects.Particles.ParticleEmitter;
  private targetCollider?: Phaser.Physics.Arcade.Collider;
  private floorCollider?: Phaser.Physics.Arcade.Collider;
  private worldBoundsHandler?: (body: Phaser.Physics.Arcade.Body) => void;
  private isDestroyed: boolean = false;
  private lastHitTimeByTarget: Map<any, number> = new Map();
  private pulseTimerEvent?: Phaser.Time.TimerEvent;
  private lifespanTimerEvent?: Phaser.Time.TimerEvent;
  private trailGraphics?: Phaser.GameObjects.Graphics;
  private motionOutlineGraphics?: Phaser.GameObjects.Graphics;
  private liveTimerGraphics?: Phaser.GameObjects.Graphics;
  private liveTimerText?: Phaser.GameObjects.Text;
  private readonly totalLifespanMs: number;
  private readonly expiresAtMs: number;
  private trailPositions: Array<{ x: number; y: number }> = [];
  private readonly isStationarySpell: boolean;
  private readonly spellShapeType: 'SPHERE' | 'RING_VORTEX' | 'LANCE_RAY' | 'WALL';
  private readonly spellRadius: number;
  private readonly travelAngleRad: number;
  private currentSpeedPx: number = 0;
  private maxSpeedPx: number = 0;
  private accelPxPerSec2: number = 0;
  private lastPostUpdateTimeMs: number = 0;

  constructor(scene: Phaser.Scene, config: ElementalBallSpellConfig) {
    super(scene, config.x, config.y);
    this.element = config.element;
    this.color = config.color;
    this.phenomenon = config.phenomenon;
    this.visuals = getElementVisuals(config.element, config.color);

    const shapeType = this.phenomenon?.blueprint.shape.shapeType ?? 'SPHERE';
    const isStationary = this.phenomenon?.movementState.type === 'STATIONARY';
    const behaviorVariant = isStationary ? 'stationary' : 'projectile';
    this.isStationarySpell = isStationary;
    this.spellShapeType = shapeType;

    if (!isStationary && this.phenomenon?.movementState.type === 'LINEAR_PROJECTILE') {
      const m = this.phenomenon.movementState;
      this.currentSpeedPx = Math.hypot(config.vx, config.vy);
      this.maxSpeedPx =
        m.maxSpeedTiles !== undefined ? tilesToPx(m.maxSpeedTiles) : this.currentSpeedPx;
      this.accelPxPerSec2 =
        m.accelerationTilesPerSec2 !== undefined ? tilesToPx(m.accelerationTilesPerSec2) : 0;
    }

    const defaultAngle = getDefaultProjectileAngleRad();
    const hasVelocity = Math.hypot(config.vx, config.vy) > 1e-3;
    const travelAngle =
      !isStationary && hasVelocity
        ? Math.atan2(config.vy, config.vx)
        : this.phenomenon
        ? this.phenomenon.getDirectionAngleRad()
        : defaultAngle;
    this.travelAngleRad = travelAngle;
    const deltaRotation = travelAngle - defaultAngle;

    const radius =
      config.radius ??
      (this.phenomenon?.blueprint.shape.radiusTiles !== undefined
        ? Math.max(16, Math.round(tilesToPx(this.phenomenon.blueprint.shape.radiusTiles) * 0.45))
        : 22);
    this.spellRadius = radius;

    // 1. Visuals: Spritesheet binding (Activation -> Behavior Loop) or shape-specific procedural geometry
    const normElem = (this.element || 'fire').toLowerCase();
    const shapeSlug = shapeType.toLowerCase();
    const loopCandidates = [
      `${normElem}_${shapeSlug}_${behaviorVariant}`,
      `${normElem}_${shapeSlug}`,
    ];
    const loopTextureKey = loopCandidates.find((key) => scene.textures.exists(key));
    const activationKey = `${normElem}_${shapeSlug}_activation`;
    const hasActivationTexture = scene.textures.exists(activationKey);

    let wallW = tilesToPx(0.85);
    let wallH = tilesToPx(1.85);
    const tubeLen = tilesToPx(1.9);      // Horizontal vortex funnel length (along East +X)
    const tubeDiameter = tilesToPx(1.1); // Cross-sectional vortex diameter

    const originX =
      shapeType === 'WALL'
        ? 0.5
        : shapeType === 'SPHERE' && !isStationary
        ? 0.65
        : shapeType === 'RING_VORTEX' && !isStationary
        ? 0.58
        : shapeType === 'LANCE_RAY' && !isStationary
        ? 0.6
        : 0.5;
    const originY =
      shapeType === 'WALL'
        ? 0.9
        : 0.5;

    const targetDisplayPx =
      shapeType === 'SPHERE'
        ? tilesToPx(1.0) // 96px on 128px sheet (crisp pixel art)
        : shapeType === 'LANCE_RAY'
        ? tilesToPx(1.65)
        : shapeType === 'WALL'
        ? tilesToPx(2.0)
        : tilesToPx(1.95); // Horizontal RING_VORTEX funnel tube

    const initialTexKey = hasActivationTexture ? activationKey : loopTextureKey;

    if (initialTexKey) {
      const sprite = scene.add.sprite(0, 0, initialTexKey, 0);
      sprite.setOrigin(originX, originY);

      const scale = targetDisplayPx / Math.max(1, sprite.width);
      sprite.setScale(scale);

      if (
        shapeType === 'RING_VORTEX' ||
        shapeType === 'LANCE_RAY' ||
        (shapeType === 'SPHERE' && !isStationary)
      ) {
        this.setRotation(deltaRotation);
        if (Math.cos(travelAngle) < -0.1) {
          sprite.setFlipY(true);
        }
      } else if (!isStationary && Math.cos(travelAngle) < 0) {
        // Upright traveling WALL stays vertical and mirrors horizontally
        sprite.setFlipX(true);
      }

      const startLoop = () => {
        if (this.isDestroyed || !sprite.scene || !loopTextureKey) return;
        const loopAnimKey = `${loopTextureKey}_loop`;
        sprite.setTexture(loopTextureKey, 0);
        sprite.setOrigin(originX, originY);
        const loopScale = targetDisplayPx / Math.max(1, sprite.width);
        sprite.setScale(loopScale);
        if (scene.anims.exists(loopAnimKey)) {
          sprite.anims.timeScale = 1.0;
          sprite.play(loopAnimKey);
        }
      };

      const actAnimKey = `${activationKey}_once`;
      if (hasActivationTexture && scene.anims.exists(actAnimKey)) {
        sprite.anims.timeScale = isStationary ? 1.0 : 2.0; // Rapid 200ms ignite before streaking loop
        sprite.play(actAnimKey);
        sprite.once('animationcomplete', startLoop);
      } else {
        startLoop();
      }

      this.add(sprite);
    } else if (shapeType === 'RING_VORTEX') {
      this.setRotation(deltaRotation);
      this.buildVortexVisuals(scene, tubeLen, tubeDiameter, isStationary);
    } else if (shapeType === 'WALL') {
      if (!isStationary && Math.cos(travelAngle) < 0) {
        this.setScale(-1, 1);
      }
      wallW = Math.max(54, Math.round(radius * 1.1));
      wallH = Math.max(112, Math.round(radius * 2.1));
      this.buildStationaryWallVisuals(scene, wallW, wallH);
    } else if (shapeType === 'LANCE_RAY') {
      this.setRotation(deltaRotation);
      this.buildSpearProjectileVisuals(scene, radius);
    } else {
      if (!isStationary) {
        this.setRotation(deltaRotation);
      }
      this.buildSphereVisuals(scene, radius, isStationary);
    }

    // Dynamic Projectile Motion Wake & Swept Bow Outline (distinguishes projectiles cleanly from stationary spawns)
    if (!isStationary) {
      this.motionOutlineGraphics = scene.add.graphics();
      this.add(this.motionOutlineGraphics);

      this.trailGraphics = scene.add.graphics();
      this.trailGraphics.setDepth(19);
      this.trailGraphics.setBlendMode(Phaser.BlendModes.ADD);
      this.trailPositions.push({ x: config.x, y: config.y });
    }

    // Live countdown timer HUD (upright world-space bar + seconds label)
    const lifespanMs =
      this.phenomenon
        ? this.phenomenon.blueprint.lifetimeTicks * 100
        : (config.lifespan ?? 2500);
    this.totalLifespanMs = Math.max(100, lifespanMs);
    this.expiresAtMs = (scene.time?.now ?? Date.now()) + this.totalLifespanMs;

    this.liveTimerGraphics = scene.add.graphics();
    this.liveTimerGraphics.setDepth(25);

    this.liveTimerText = scene.add.text(config.x, config.y, `${(this.totalLifespanMs / 1000).toFixed(1)}s`, {
      fontSize: '10px',
      fontFamily: 'monospace',
      fontStyle: 'bold',
      color: '#f8fafc',
      stroke: '#090d16',
      strokeThickness: 2.5,
    });
    this.liveTimerText.setOrigin(0.5, 1);
    this.liveTimerText.setDepth(26);

    scene.events.on('postupdate', this.handlePostUpdate, this);

    this.setDepth(20);
    scene.add.existing(this);

    // 2. Arcade Physics Body & Full Gravity Cancellation (straight directional flight, no collision termination)
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    const worldGravY = scene.physics.world.gravity?.y ?? 800;

    if (body) {
      body.setGravityY(-worldGravY);
      if (shapeType === 'WALL') {
        body.setSize(wallW, wallH);
        body.setOffset(-wallW / 2, -wallH);
      } else if (shapeType === 'RING_VORTEX') {
        const cosA = Math.abs(Math.cos(travelAngle));
        const sinA = Math.abs(Math.sin(travelAngle));
        const bodyW = Math.max(24, Math.round(cosA * tubeLen + sinA * tubeDiameter));
        const bodyH = Math.max(24, Math.round(sinA * tubeLen + cosA * tubeDiameter));
        body.setSize(bodyW, bodyH);
        body.setOffset(-bodyW / 2, -bodyH / 2);
      } else {
        body.setCircle(radius, -radius, -radius);
      }

      if (isStationary) {
        body.setImmovable(true);
        body.setVelocity(0, 0);
      } else {
        body.setVelocity(config.vx, config.vy);
        body.setCollideWorldBounds(true);
        body.onWorldBounds = true;

        this.worldBoundsHandler = (eventBody: Phaser.Physics.Arcade.Body) => {
          if (eventBody === body && !this.isDestroyed) {
            this.spawnImpactFlash(this.x, this.y);
            this.vanish();
          }
        };
        scene.physics.world.on('worldbounds', this.worldBoundsHandler);

        if (config.floorGroup) {
          this.floorCollider = scene.physics.add.overlap(this, config.floorGroup, () => {
            if (this.isDestroyed) return;
            // Only impact the floor when moving downward so ground-placed horizontal/upward casts don't self-destruct at spawn
            if (body.velocity.y > 0) {
              this.spawnImpactFlash(this.x, this.y);
              this.vanish();
            }
          });
        }
      }
    }

    // 3. Directional Particle Wake / Ambient Aura
    if (scene.textures.exists('side_torch')) {
      const travelDeg = Phaser.Math.RadToDeg(travelAngle);
      this.particles = scene.add.particles(0, 0, 'side_torch', {
        speed: isStationary ? this.visuals.particleSpeed * 0.55 : { min: 45, max: 110 },
        angle: isStationary ? { min: 0, max: 360 } : { min: travelDeg + 155, max: travelDeg + 205 },
        scale: this.visuals.particleScale,
        frequency: isStationary ? this.visuals.particleFrequency * 2.2 : 14,
        blendMode: 'ADD',
        tint: this.visuals.particleTint,
        lifespan: this.visuals.particleLifespan,
      });
      this.particles.startFollow(this);
      this.particles.setDepth(19);
    }

    // 4. Target Overlap Collision (pass-through with per-target cooldown; never terminates phenomenon)
    if (config.targets && body) {
      this.targetCollider = scene.physics.add.overlap(this, config.targets, (_spell, targetObj) => {
        this.hitEntity(targetObj as any, config.onHitEntity);
      });
    }

    // 5. Advance Phenomenon 10Hz Simulation Clock & Live Vanish Timer
    if (this.phenomenon) {
      this.pulseTimerEvent = scene.time.addEvent({
        delay: 100,
        loop: true,
        callback: () => {
          if (this.isDestroyed || !this.phenomenon) return;
          this.phenomenon.currentPosition.x = this.x;
          this.phenomenon.currentPosition.y = this.y;
          this.phenomenon.tick();
          if (this.phenomenon.isDestroyed && !this.isDestroyed) {
            this.vanish();
          }
        },
      });
    }

    this.lifespanTimerEvent = scene.time.delayedCall(this.totalLifespanMs, () => {
      if (!this.isDestroyed) {
        this.vanish();
      }
    });
  }

  private buildSphereVisuals(scene: Phaser.Scene, radius: number, isStationary: boolean): void {
    const outerAura = scene.add.circle(0, 0, radius + 6, this.visuals.auraColor, this.visuals.auraAlpha);
    outerAura.setBlendMode(Phaser.BlendModes.ADD);

    const mainBall = scene.add.circle(0, 0, radius, this.visuals.ballColor, 0.95);
    mainBall.setStrokeStyle(2, 0x111827, 0.8);

    const innerCore = scene.add.circle(0, 0, radius * 0.45, this.visuals.coreColor, this.visuals.coreAlpha);
    innerCore.setBlendMode(Phaser.BlendModes.ADD);

    const children: Phaser.GameObjects.GameObject[] = [outerAura, mainBall, innerCore];

    if (isStationary) {
      const zoneRing = scene.add.ellipse(0, radius * 0.75, radius * 2.4, radius * 0.8);
      zoneRing.setStrokeStyle(2, this.visuals.ballColor, 0.85);
      children.unshift(zoneRing);
    }

    this.add(children);

    scene.tweens.add({
      targets: outerAura,
      scaleX: 1.32,
      scaleY: 1.32,
      alpha: this.visuals.auraAlpha * 0.45,
      duration: 280,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private handlePostUpdate(time: number): void {
    if (this.isDestroyed) return;

    // Update upright world-space live timer HUD above the phenomenon
    if (this.liveTimerGraphics && this.liveTimerText) {
      const now = this.scene?.time?.now ?? time;
      const remMs = Math.max(0, this.expiresAtMs - now);
      const frac = Phaser.Math.Clamp(remMs / this.totalLifespanMs, 0, 1);
      const verticalOffset =
        this.spellShapeType === 'WALL'
          ? tilesToPx(1.88)
          : this.spellShapeType === 'RING_VORTEX'
          ? tilesToPx(0.74)
          : Math.max(30, this.spellRadius + 16);

      const hudX = this.x;
      const hudY = this.y - verticalOffset;
      const barW = 36;
      const barH = 4;

      this.liveTimerGraphics.clear();
      this.liveTimerGraphics.fillStyle(0x090d16, 0.72);
      this.liveTimerGraphics.fillRoundedRect(hudX - barW / 2 - 1, hudY - barH / 2 - 1, barW + 2, barH + 2, 2);
      if (frac > 0) {
        this.liveTimerGraphics.fillStyle(this.visuals.ballColor, 0.95);
        this.liveTimerGraphics.fillRoundedRect(
          hudX - barW / 2,
          hudY - barH / 2,
          Math.max(2, barW * frac),
          barH,
          1.5
        );
      }

      this.liveTimerText.setPosition(hudX, hudY - 4);
      this.liveTimerText.setText(`${(remMs / 1000).toFixed(1)}s`);
    }

    if (this.isStationarySpell) return;

    const body = this.body as Phaser.Physics.Arcade.Body | undefined;
    if (body && this.accelPxPerSec2 > 0 && this.currentSpeedPx < this.maxSpeedPx) {
      const dtSec =
        this.lastPostUpdateTimeMs > 0
          ? Math.min(0.05, Math.max(0.001, (time - this.lastPostUpdateTimeMs) / 1000))
          : 1 / 60;
      this.currentSpeedPx = Math.min(
        this.maxSpeedPx,
        this.currentSpeedPx + this.accelPxPerSec2 * dtSec
      );
      const dirX = Math.cos(this.travelAngleRad);
      const dirY = Math.sin(this.travelAngleRad);
      body.setVelocity(dirX * this.currentSpeedPx, dirY * this.currentSpeedPx);
    }
    this.lastPostUpdateTimeMs = time;

    if (
      body &&
      (this.spellShapeType === 'SPHERE' ||
        this.spellShapeType === 'RING_VORTEX' ||
        this.spellShapeType === 'LANCE_RAY') &&
      Math.hypot(body.velocity.x, body.velocity.y) > 20
    ) {
      this.setRotation(Math.atan2(body.velocity.y, body.velocity.x) - getDefaultProjectileAngleRad());
    }

    // Record world trail coordinates for wake ribbon
    this.trailPositions.push({ x: this.x, y: this.y });
    if (this.trailPositions.length > 9) {
      this.trailPositions.shift();
    }

    if (this.trailGraphics) {
      this.trailGraphics.clear();
      const len = this.trailPositions.length;
      const baseWidth =
        this.spellShapeType === 'WALL'
          ? tilesToPx(0.85)
          : this.spellShapeType === 'RING_VORTEX'
          ? tilesToPx(0.95)
          : Math.max(14, this.spellRadius * 1.15);

      for (let i = 1; i < len; i++) {
        const p0 = this.trailPositions[i - 1];
        const p1 = this.trailPositions[i];
        const t = i / len;
        this.trailGraphics.lineStyle(Math.max(2, baseWidth * t * 0.72), this.visuals.auraColor, t * 0.36);
        this.trailGraphics.lineBetween(p0.x, p0.y, p1.x, p1.y);
        this.trailGraphics.lineStyle(Math.max(1, baseWidth * t * 0.28), this.visuals.coreColor, t * 0.45);
        this.trailGraphics.lineBetween(p0.x, p0.y, p1.x, p1.y);
      }
    }

    // Animated swept bow-wave outline in local East (+X) flight coordinates
    if (
      this.motionOutlineGraphics &&
      (this.spellShapeType === 'SPHERE' ||
        this.spellShapeType === 'RING_VORTEX' ||
        this.spellShapeType === 'LANCE_RAY')
    ) {
      const g = this.motionOutlineGraphics;
      g.clear();
      const pulse = 0.85 + 0.15 * Math.sin(time * 0.028);
      const r =
        this.spellShapeType === 'SPHERE'
          ? tilesToPx(0.42)
          : this.spellShapeType === 'RING_VORTEX'
          ? tilesToPx(0.56)
          : Math.max(18, this.spellRadius * 1.1);
      g.lineStyle(2.5, this.visuals.coreColor, 0.52 * pulse);
      g.beginPath();
      g.arc(tilesToPx(0.08), 0, r * 0.92, -Math.PI * 0.42, Math.PI * 0.42, false);
      g.strokePath();

      g.lineStyle(2, this.visuals.ballColor, 0.42 * pulse);
      g.beginPath();
      g.moveTo(-r * 0.15, -r * 0.75 * pulse);
      g.lineTo(-r * 1.55 * pulse, -r * 0.22);
      g.moveTo(-r * 0.15, r * 0.75 * pulse);
      g.lineTo(-r * 1.55 * pulse, r * 0.22);
      g.strokePath();
    }
  }

  private buildVortexVisuals(
    scene: Phaser.Scene,
    tubeLen: number,
    tubeDiameter: number,
    isStationary: boolean
  ): void {
    const funnelGroup = scene.add.container(0, 0);
    const g = scene.add.graphics();
    const layers = 7;

    // Horizontal translucent funnel tube oriented along East (+X)
    g.fillStyle(this.visuals.auraColor, this.visuals.auraAlpha * 0.45);
    g.fillRoundedRect(-tubeLen * 0.5, -tubeDiameter * 0.45, tubeLen, tubeDiameter * 0.9, 12);

    // Stacked vertical vortex rings expanding from West base (-X) to East mouth (+X)
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1); // 0 West base -> 1 East mouth
      const xPos = -tubeLen * 0.44 + t * (tubeLen * 0.88);
      const ringW = Math.max(12, Math.round(tubeLen * 0.14));
      const ringH = tubeDiameter * (0.58 + 0.42 * t);

      g.lineStyle(4, this.visuals.ballColor, 0.92);
      g.strokeEllipse(xPos, 0, ringW, ringH);
      g.lineStyle(2, this.visuals.coreColor, 0.85);
      g.strokeEllipse(xPos, 0, ringW * 0.65, ringH * 0.72);
    }

    if (isStationary) {
      g.lineStyle(2, this.visuals.coreColor, 0.75);
      g.strokeEllipse(-tubeLen * 0.46, 0, 18, tubeDiameter * 0.85);
    }

    funnelGroup.add(g);
    this.add(funnelGroup);

    scene.tweens.add({
      targets: funnelGroup,
      scaleY: { from: 0.92, to: 1.08 },
      duration: 240,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private buildSpearProjectileVisuals(scene: Phaser.Scene, radius: number): void {
    const g = scene.add.graphics();
    const len = Math.max(44, radius * 2.8);
    const halfH = Math.max(7, Math.round(radius * 0.48));

    // Glowing trail aura
    g.fillStyle(this.visuals.auraColor, 0.4);
    g.fillRoundedRect(-len * 0.85, -halfH * 1.4, len * 1.4, halfH * 2.8, halfH);

    // Elemental lance shaft
    g.fillStyle(this.visuals.ballColor, 0.95);
    g.lineStyle(2, 0x0f172a, 0.85);
    g.beginPath();
    g.moveTo(len * 0.85, 0);                 // Razor East tip
    g.lineTo(len * 0.22, -halfH * 1.25);     // Upper barb
    g.lineTo(-len * 0.75, -halfH * 0.55);    // Upper shaft
    g.lineTo(-len * 0.95, -halfH * 1.35);    // Upper tail fin
    g.lineTo(-len * 0.65, 0);                // Rear notch
    g.lineTo(-len * 0.95, halfH * 1.35);     // Lower tail fin
    g.lineTo(-len * 0.75, halfH * 0.55);     // Lower shaft
    g.lineTo(len * 0.22, halfH * 1.25);      // Lower barb
    g.closePath();
    g.fillPath();
    g.strokePath();

    // Hot luminous inner spear core
    g.fillStyle(this.visuals.coreColor, 0.92);
    g.beginPath();
    g.moveTo(len * 0.62, 0);
    g.lineTo(len * 0.15, -halfH * 0.5);
    g.lineTo(-len * 0.55, 0);
    g.lineTo(len * 0.15, halfH * 0.5);
    g.closePath();
    g.fillPath();

    this.add(g);
  }

  private buildStationaryWallVisuals(scene: Phaser.Scene, width: number, height: number): void {
    const g = scene.add.graphics();
    const halfW = width / 2;

    // Ground glow pedestal
    g.fillStyle(this.visuals.auraColor, 0.35);
    g.fillEllipse(0, -4, width * 1.35, 18);

    // Main elemental bastion spire / monolith rising from y=0 upward
    g.fillStyle(this.visuals.ballColor, 0.95);
    g.lineStyle(2, 0x0f172a, 0.9);
    g.beginPath();
    g.moveTo(-halfW, 0);
    g.lineTo(halfW, 0);
    g.lineTo(halfW * 0.85, -height * 0.78);
    g.lineTo(0, -height);
    g.lineTo(-halfW * 0.85, -height * 0.78);
    g.closePath();
    g.fillPath();
    g.strokePath();

    // Inner rune energy vein
    g.fillStyle(this.visuals.coreColor, 0.78);
    g.fillRoundedRect(-halfW * 0.24, -height * 0.8, halfW * 0.48, height * 0.68, 4);

    // Flanking side spikes
    g.fillStyle(this.visuals.auraColor, 0.9);
    g.fillTriangle(-halfW * 1.15, 0, -halfW * 0.65, 0, -halfW * 0.9, -height * 0.45);
    g.fillTriangle(halfW * 1.15, 0, halfW * 0.65, 0, halfW * 0.9, -height * 0.45);

    this.add(g);

    scene.tweens.add({
      targets: this,
      scaleY: { from: 0.25, to: 1.0 },
      duration: 180,
      ease: 'Back.easeOut',
    });
  }

  /**
   * Processes hit on an entity with cooldown throttling and Phenomenon penetration rules.
   */
  private hitEntity(targetObj: any, onHitEntity?: (target: any) => void): void {
    if (this.isDestroyed) return;

    const cooldownTicks = this.phenomenon ? this.phenomenon.getHitCooldownTicks() : 999;
    const cooldownMs = cooldownTicks * 100;
    const now = this.scene?.time?.now ?? Date.now();
    const prevHit = this.lastHitTimeByTarget.get(targetObj) ?? -Infinity;

    if (now - prevHit < cooldownMs) {
      return;
    }
    this.lastHitTimeByTarget.set(targetObj, now);

    const combatEntity: CombatEntity | undefined =
      targetObj && typeof targetObj.takeDamage === 'function'
        ? targetObj
        : targetObj?.getData && targetObj.getData('combatEntity');

    if (combatEntity) {
      if (this.phenomenon) {
        this.phenomenon.handleEntityOverlap(combatEntity);
      } else {
        combatEntity.takeDamage(25, this.element);
      }
    }

    onHitEntity?.(targetObj);

    this.spawnImpactFlash(combatEntity?.isoX ?? this.x, combatEntity?.isoY ?? this.y);

    if (this.phenomenon?.isDestroyed) {
      this.vanish();
    }
  }

  private spawnImpactFlash(x: number, y: number): void {
    const scene = this.scene;
    if (!scene) return;
    const flash = scene.add.circle(x, y, 12, this.visuals.coreColor, 0.75);
    flash.setBlendMode(Phaser.BlendModes.ADD);
    flash.setDepth(22);
    scene.tweens.add({
      targets: flash,
      scaleX: 1.6,
      scaleY: 1.6,
      alpha: 0,
      duration: 150,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });
  }

  /**
   * Smoothly vanishes the phenomenon when its live countdown timer expires.
   */
  public vanish(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;

    const scene = this.scene;
    if (this.phenomenon && !this.phenomenon.isDestroyed) {
      this.phenomenon.dissipate();
    }

    if (this.particles) {
      this.particles.stop();
    }
    if (this.liveTimerGraphics) {
      this.liveTimerGraphics.destroy();
      this.liveTimerGraphics = undefined;
    }
    if (this.liveTimerText) {
      this.liveTimerText.destroy();
      this.liveTimerText = undefined;
    }
    if (this.trailGraphics) {
      this.trailGraphics.clear();
    }
    if (this.targetCollider && scene?.physics?.world) {
      scene.physics.world.removeCollider(this.targetCollider);
      this.targetCollider = undefined;
    }
    if (this.floorCollider && scene?.physics?.world) {
      scene.physics.world.removeCollider(this.floorCollider);
      this.floorCollider = undefined;
    }
    if (this.worldBoundsHandler && scene?.physics?.world) {
      scene.physics.world.off('worldbounds', this.worldBoundsHandler);
      this.worldBoundsHandler = undefined;
    }
    const body = this.body as Phaser.Physics.Arcade.Body | undefined;
    if (body) {
      body.setVelocity(0, 0);
      body.enable = false;
    }

    if (!scene) {
      this.destroy();
      return;
    }

    scene.tweens.add({
      targets: this,
      alpha: 0,
      scaleX: this.scaleX * 0.72,
      scaleY: this.scaleY * 0.72,
      duration: 180,
      ease: 'Quad.easeIn',
      onComplete: () => {
        this.destroy();
      },
    });
  }

  /** Backwards-compatible alias that routes expiration to `vanish()`. */
  public explode(): void {
    this.vanish();
  }

  destroy(fromScene?: boolean): void {
    if (this.scene?.events) {
      this.scene.events.off('postupdate', this.handlePostUpdate, this);
    }
    if (this.liveTimerGraphics) {
      this.liveTimerGraphics.destroy();
      this.liveTimerGraphics = undefined;
    }
    if (this.liveTimerText) {
      this.liveTimerText.destroy();
      this.liveTimerText = undefined;
    }
    if (this.trailGraphics) {
      this.trailGraphics.destroy();
      this.trailGraphics = undefined;
    }
    if (this.motionOutlineGraphics) {
      this.motionOutlineGraphics.destroy();
      this.motionOutlineGraphics = undefined;
    }
    if (this.pulseTimerEvent) {
      this.pulseTimerEvent.remove(false);
      this.pulseTimerEvent = undefined;
    }
    if (this.lifespanTimerEvent) {
      this.lifespanTimerEvent.remove(false);
      this.lifespanTimerEvent = undefined;
    }
    if (this.targetCollider && this.scene?.physics?.world) {
      this.scene.physics.world.removeCollider(this.targetCollider);
      this.targetCollider = undefined;
    }
    if (this.floorCollider && this.scene?.physics?.world) {
      this.scene.physics.world.removeCollider(this.floorCollider);
      this.floorCollider = undefined;
    }
    if (this.worldBoundsHandler && this.scene?.physics?.world) {
      this.scene.physics.world.off('worldbounds', this.worldBoundsHandler);
      this.worldBoundsHandler = undefined;
    }
    if (this.particles) {
      this.particles.stop();
      this.particles.destroy();
      this.particles = undefined;
    }
    this.lastHitTimeByTarget.clear();
    super.destroy(fromScene);
  }
}

export class SphereSpellEntity extends ElementalBallSpell {}
export class VortexSpellEntity extends ElementalBallSpell {}
export class SpearSpellEntity extends ElementalBallSpell {}
export class WallSpellEntity extends ElementalBallSpell {}
export class StationaryZoneSpellEntity extends ElementalBallSpell {}
