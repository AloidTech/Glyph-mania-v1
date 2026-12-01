# Combat, Phenomenon Activation & Damage System Documentation

> Architecture reference for the standardized Tile Unit coordinate layer, 10Hz discrete simulation clock, glyph composition parsing, inherited Projectile/Stationary Phenomenon hierarchy, spatial collision resolution, Damage Engine, and Status Effect Manager in **Glyph Mania v1**.

---

## 1. End-to-End Spell & Combat Pipeline

```mermaid
flowchart TD
    G["Glyph Composition (Effector + Form Augmentor + Cardinal Anchors)"] --> GA["glyph_activation.ts (executeGlyphActivation)"]
    GA -->|"Read stores / fallbacks"| RES["resolveGlyphElement / Form / Position / Payloads"]
    RES --> ASM["PhenomenonAssembler.assemble()"]
    ASM -->|"Stationary vs Projectile × Shape"| SUB["Concrete BasePhenomenon Subclass"]
    SUB --> VIS["Phaser Spell Entity (Sphere / Vortex / Spear / StationaryZone)"]
    VIS -->|"Overlap / Contact + Cooldown Gate"| OVERLAP["phenomenon.handleEntityOverlap(target)"]
    OVERLAP -->|"Direct Hit Damage"| DMG["DamageEngine.processHit()"]
    OVERLAP -->|"Attach Payloads"| SEM["StatusEffectManager.attachEffect()"]
    SEM -->|"10Hz Tick Loop (SideTrainingDummy.tick)"| TICK["StatusEffectManager.tickEntityEffects()"]
    TICK -->|"Interval Elapsed"| DOT["DamageEngine.processPeriodicDamage()"]
    DMG -->|"CombatTextBus Event"| UI["Scene Floating Combat Text"]
    DOT -->|"CombatTextBus Event"| UI
```

---

## 2. Standardized Tile Units & Responsive Side-View Arena

All gameplay sizes, speeds, ranges, and world dimensions are expressed in logical **Tile Units (`TU`)** and converted to canvas pixels at runtime via [`tile_config.ts`](../frontend/src/game/config/tile_config.ts).

| Constant / Helper | Value / Definition | Purpose |
| :--- | :--- | :--- |
| `TILE_CONFIG.TILE_SIZE_PX` | `96` px (`1 TU`) | Baseline scale matching dungeon platform tile width |
| `TILE_CONFIG.FLOOR_HEIGHT_TILES` | `128 / 96` (`~1.33 TU`) | Platform slab height |
| `TILE_CONFIG.ARENA_WIDTH_TILES` | `20 TU` (`1920 px` min) | Scrollable side-view arena minimum width |
| `TILE_CONFIG.ARENA_MIN_HEIGHT_TILES` | `8 TU` (`768 px` min) | Minimum side-view arena height |
| `TILE_CONFIG.DEFAULT_CAMERA_ZOOM` | `1.35` | Default close action camera zoom |
| `TILE_CONFIG.PLAYER_SPEED_TILES` | `2.5 TU/s` (`240 px/s`) | Horizontal walk speed |
| `TILE_CONFIG.PLAYER_JUMP_VELOCITY_TILES` | `5.0 TU/s` (`480 px/s`) | Vertical jump impulse |
| `TILE_CONFIG.GRAVITY_Y_TILES` | `8.5 TU/s²` (`816 px/s²`) | World arcade gravity |
| `TILE_CONFIG.GLYPH_PLACE_OFFSET_TILES` | `0.5 TU` (`48 px`) | Forward glyph placement distance |
| `TILE_CONFIG.GLYPH_PICKUP_RANGE_X_TILES` / `Y` | `1.0 TU` / `0.67 TU` | Glyph pickup reach box |
| `TILE_CONFIG.GLYPH_ACTIVATION_RANGE_TILES` | `0.75 TU` (`72 px`) | Placed glyph activation distance |
| `TILE_CONFIG.GLYPH_CLICK_RADIUS_TILES` | `0.5 TU` (`48 px`) | Click selection tolerance |
| `TILE_CONFIG.DUMMY_RADIUS_TILES` | `0.35 TU` | Dummy logical collision radius |
| `TILE_CONFIG.DUMMY_HITBOX_W_TILES` / `H` | `0.67 TU` / `1.46 TU` | Dummy physics body dimensions |
| `tilesToPx(t)` / `tilesToPxFloat(t)` / `pxToTiles(px)` | Conversion helpers | Shared pixel ↔ TU translation |

### Side-View Test Mode & Viewport Scaling
- Only **`TestingGroundSideScene`** remains active for Testing Ground runs ([`config.ts`](../frontend/src/game/config.ts), [`PhaserCanvas.tsx`](../frontend/src/components/PhaserCanvas.tsx), [`TestingGroundUi.tsx`](../frontend/src/components/SceneUi/TestingGroundUi.tsx), [`store.ts`](../frontend/src/lib/stores/store.ts)).
- Phaser uses `Phaser.Scale.RESIZE` (`window.innerWidth × window.innerHeight`) instead of a fixed `1280×720` canvas.
- `TestingGroundSideScene` creates an arena at least `20 TU × 8 TU` (`max(tilesToPx(20), viewW)` by `max(tilesToPx(8), viewH)`) and applies:
  $$\text{effectiveZoom} = \max\left(\text{DEFAULT\_CAMERA\_ZOOM},\; \frac{\text{viewW}}{\text{arenaWidth}},\; \frac{\text{viewH}}{\text{arenaHeight}}\right)$$
  on startup and on `scale` `'resize'` events, eliminating black letterbox bars across aspect ratios while zooming in on combat.

---

## 3. Discrete 10Hz Simulation Clock

[`tick_engine.ts`](../frontend/src/game/engine/tick_engine.ts) fixes all combat math, phenomenon lifetimes, movement integration, and DoT timers to **10 ticks per second**:

- `GAME_TICK_CONFIG.TICK_HZ = 10`
- `GAME_TICK_CONFIG.TICK_DELTA_SEC = 0.10` (`100 ms` per tick)
- `secondsToTicks(sec)` / `ticksToSeconds(ticks)` convert durations consistently, matching the `10 fps` frame rate of phenomenon spritesheets (`*_loop`).

---

## 4. Glyph Composition Parsing & Activation Engine

[`glyph_activation.ts`](../frontend/src/game/engine/glyph_activation.ts) inspects a glyph's `composition` (`effector`, `augments` / diagonal form slots, `directions` / cardinal position anchors) plus activation context (`'held'` vs `'placed'`) to assemble a spell:

1. **Element & Effect Payload Resolution (`resolveGlyphElement`, `resolveElementPayloads`)**
   - Reads element base damage (`storedSigil?.baseHitDamage ?? storedElement?.baseHitDamage`), colors, and bound effects from `useElementsStore`, `useEffectsStore`, and `useAdminSigilsStore`.
   - Applies tier scaling: `rawBaseDamage + Math.max(0, tier - 1) * 10`.
   - Falls back to canonical defaults when offline:
     - `fire`: base `34`, `BURNING` (`8` dmg every `10` ticks for `40` ticks) + `MELT_ARMOR` (`-0.2` mult for `60` ticks).
     - `water`: base `28`, `SLOW` (`-0.35` mult for `50` ticks) + `CHILL` (`5` dmg, `-0.15` mult every `10` ticks for `30` ticks).
     - `earth`: base `40`, `CRUSH_ARMOR` (`-5` flat for `60` ticks) + `CRUSH` (`12` dmg every `6` ticks for `24` ticks).
     - `air`: base `24`, `BLEED_LACERATE` (`6` dmg every `5` ticks for `30` ticks) + `VORTEX_PULL` (`-0.3` mult every `2` ticks for `20` ticks).

2. **Form Augmentor Mapping (`resolveGlyphForm`)**

| Form Type | Mapped Shape (`shapeType`) | Radius (`TU`) | Penetration | Hit / Tick Multipliers | Lifetime |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `dash` | `LANCE_RAY` | `0.42 TU` | `3` | `1.25×` hit / `0.85×` tick | `2.5s` |
| `whirl` | `RING_VORTEX` (Horizontal East-Facing Funnel Tube) | `1.15 TU` | `6` | `0.72×` hit / `1.35×` tick | `4.5s` |
| `compress` | `WALL` (Stationary Monolith or Surging Wave) | `0.85 TU` | `8` | `1.35×` hit / `1.15×` tick | `5.5s` |
| `condense` *(default)* | `SPHERE` | `0.48 TU` | `1` | `1.0×` hit / `1.0×` tick | `3.5s` |

3. **Position Sigils (`Projection` vs `Station`) & Parchment-Relative Direction System (`resolveGlyphPosition`, `computeNominalGlyphDirectionAngleRad`, `resolvePhenomenonDirectionAngleRad`)**
   - **Solidity & Behavior Selection (`1–4` Cardinals, Uniform `PositionType`)**:
     - A solid glyph requires **1 to 4** filled cardinal slots (`top`, `right`, `bottom`, `left`), all using the **same** `PositionType`:
       - **`Projection`** (`positionType: 'projection'`, e.g. `aug-position` / `aug-pos-projection`) $\rightarrow$ **`LINEAR_PROJECTILE`**.
       - **`Station`** (`positionType: 'station'`, e.g. `aug-pos-station`) $\rightarrow$ **`STATIONARY`** (`projectileSpeedTiles: 0`).
     - Projectile speeds in `TU/s`: `LANCE_RAY` (`11.5`), `SPHERE` (`7.5`), `WALL` (`5.2`), `RING_VORTEX` (`4.6`).
   - **Parchment-Relative Normal + Flat Basis, Cardinal Skew & Per-Cast Variance**:
     - Identical in testing and live gameplay (never auto-aims or homes toward dummies/targets).
     - **Held parchment**: player aiming (`origin -> target`) defines the parchment's Normal $\mathbf{N} = (\cos\theta_{\text{base}}, \sin\theta_{\text{base}})$ and perpendicular Flat Tangent $\mathbf{F} = (-\sin\theta_{\text{base}}, \cos\theta_{\text{base}})$.
     - **Placed parchment**: surface normal (`north` on ground, `south` on ceiling, `east`/`west` on walls) defines $\mathbf{N}$, and $\mathbf{F}$ runs along the parchment's flat (negated on horizontal surfaces when `isFacingLeft === true`).
     - **Cardinal Anchor Skew**:
       - All 4 cardinal slots filled (or balanced opposing slots) $\rightarrow$ `0°` skew (strictly along $\mathbf{N}$, perpendicular to the parchment's flat).
       - Partial cardinal slots ($c_{\text{normal}} = \text{top} - \text{bottom}$, $c_{\text{flat}} = \text{right} - \text{left}$) $\rightarrow$ normalized direction $c_{\text{normal}}\mathbf{N} + c_{\text{flat}}\mathbf{F}$ (`top` = `0°` along $\mathbf{N}$; `top + right` = `+45°` diagonal from flat; `right` = `+90°` along flat; `top + left` = `-45°`; `bottom` = `180°`).
     - **Per-Cast Angle Variance**: `sampleDirectionVarianceRad()` (`±6.5°` via `DIRECTION_VARIANCE_MAX_DEG` in [`projectile_config.ts`](../frontend/src/game/config/projectile_config.ts)) adds random angular jitter on every cast so firing the same glyph twice produces slightly different angle skew.
     - **Live Countdown Timer & Non-Terminating Collisions**:
       - Projectiles cancel gravity (`setGravityY(-worldGravY)`) to travel straight along their resolved direction vector and **never** self-destruct on target overlap, floor contact, or world bounds.
       - Every phenomenon displays an upright world-space live countdown timer bar + seconds readout (`ElementalBallSpell.ts`) and smoothly fades out via `vanish()` when its lifetime expires.

---

## 5. Phenomenon Class Hierarchy & Visual Spell Entities

[`phenomenon_assembler.ts`](../frontend/src/game/engine/phenomenon_assembler.ts) instantiates one of eight concrete Shape × Behavior subclasses defined in [`phenomenon.ts`](../frontend/src/game/engine/phenomenon.ts):

### Simulation Subclasses (`BasePhenomenon`)
- **`ProjectilePhenomenon`** (`LINEAR_PROJECTILE`): advances `currentPosition` every `10Hz` tick using `speedTiles` (`tilesToPx`).
  - `SphereProjectilePhenomenon` (`shapeKind = 'SPHERE'`, hit cooldown `999` ticks — single impact per penetration).
  - `VortexProjectilePhenomenon` (`shapeKind = 'RING_VORTEX'`, hit cooldown `4` ticks / `0.4s`, increments `rotationAngleRad` by `π/4` per tick).
  - `SpearProjectilePhenomenon` (alias `LanceRayProjectilePhenomenon`, `shapeKind = 'LANCE_RAY'`, hit cooldown `999` ticks, deals **`1.15×`** damage bonus on first target struck).
  - `WallProjectilePhenomenon` (`shapeKind = 'WALL'`, hit cooldown `5` ticks / `0.5s`, sweeps along ground surface).
- **`StationaryZonePhenomenon`** (`STATIONARY`): anchored at cast origin or floor surface (`getHitCooldownTicks()` default `5` ticks / `0.5s`).
  - `SphereStationaryPhenomenon` (`shapeKind = 'SPHERE'`, hit cooldown `5` ticks).
  - `VortexStationaryPhenomenon` (`shapeKind = 'RING_VORTEX'`, hit cooldown `4` ticks, increments `rotationAngleRad` by `π/3` per tick).
  - `SpearStationaryPhenomenon` (`shapeKind = 'LANCE_RAY'`, hit cooldown `5` ticks).
  - `WallStationaryPhenomenon` (`shapeKind = 'WALL'`, hit cooldown `5` ticks).

### Spatial Collision System (`collision_system.ts`)
- [`CollisionSystem.updateCollisions`](../frontend/src/game/engine/collision_system.ts) evaluates shape-aware spatial overlaps (`CIRCLE` for `SPHERE`/`LANCE_RAY`, oriented `TUBE_BOX` aligned with `pheno.directionVector` for `RING_VORTEX`, and bottom-anchored `WALL` rectangle for `WALL`) using `radiusTiles` (`tilesToPx`), enforces `pheno.getHitCooldownTicks()` per entity in `hitHistory`, and invokes `DamageEngine.processHit` with `pheno.getStatusPayloads()` (attaching live `originContext: { phenoCenter, activationCenter }`).

### Phaser Visual Entities (`ElementalBallSpell.ts`)
- [`ElementalBallSpell.ts`](../frontend/src/game/entities/ElementalBallSpell.ts) exports `ElementalBallSpell` and shape-named wrappers (`SphereSpellEntity`, `VortexSpellEntity`, `SpearSpellEntity`, `WallSpellEntity`, `StationaryZoneSpellEntity`).
- Runs `phenomenon.tick()` at `10Hz` and hooks `scene.events.on('postupdate', ...)` to draw trailing world-space wake ribbons and animated swept bow outlines on moving projectiles (`!isStationary`).
- Binds preloaded spritesheets (`${elem}_${shape}_activation` -> plays `${act}_once`, then transitions to `${elem}_${shape}_${behavior}_loop`), rotating directional shapes (`RING_VORTEX`, `LANCE_RAY`, and projectile `SPHERE`) relative to `DEFAULT_PROJECTILE_DIRECTION = 'east'` (`0 rad`) for both projectiles and stationary spawns.
- `WALL` surging waves skip floor-impact detonation so they glide smoothly across the arena walking surface, while horizontal/angled `RING_VORTEX` projectiles fly straight along their cast trajectory from the parchment toward targets.

---

## 6. Current Damage & Status Effect Engine

The combat resolution layer is split between direct/periodic damage ([`damage_engine.ts`](../frontend/src/game/engine/damage_engine.ts)) and debuff/DoT lifecycle management ([`status_effect_manager.ts`](../frontend/src/game/engine/status_effect_manager.ts)).

### A. Direct Impact Pipeline — `DamageEngine.processHit(target, rawDamage, elementId, statusPayloads)`
1. **Invincibility Gate**:
   - If `target.stats.isInvincible` is `true`, emits `'IMMUNE'` (`0xf59e0b`) floating combat text and flashes the target amber (`0xf59e0b`).
   - Direct HP damage is skipped (`damageDealt: 0`), **but `statusPayloads` are still attached** via `StatusEffectManager.attachEffect`, returning `{ damageDealt: 0, isImmune: true, isDead: false, poiseBroken: false }`.
2. **Armor Mitigation & Damage Floor**:
   - Reads `effectiveArmor = Math.max(0, target.stats.effectiveArmor)`.
   - Computes `postArmorDamage = Math.max(1, Math.round(rawDamage - effectiveArmor))` (minimum `1` damage on non-immune hits).
   - Subtracts `postArmorDamage` from `target.stats.currentHp` (clamped at `>= 0`).
3. **Poise & Stagger Check**:
   - Computes `poiseDamage = Math.max(5, Math.round(rawDamage * 0.4))`.
   - If `!target.stats.isStaggered && target.stats.maxPoise > 0`, subtracts `poiseDamage` from `currentPoise`.
   - When `currentPoise <= 0`, clamps `currentPoise = 0`, sets `isStaggered = true`, emits `'STAGGERED!'` (`0xfbbf24`), and invokes `target.onStagger?.()` (on `SideTrainingDummy`, resets stagger and refills poise after `1500ms`).
4. **Feedback, Status Attachment & Defeat**:
   - Emits `"-${postArmorDamage}"` (`0xef4444` red) combat text and `target.flashOnHit?.(0xef4444)`.
   - Attaches each `StatusEffectPayload` via `StatusEffectManager.attachEffect`.
   - If `currentHp <= 0`, sets `isDead = true`, emits `'DEFEATED'` (`0x991b1b`), and invokes `target.onDeath?.()` (on `SideTrainingDummy`, respawns after `1200ms`).

### B. Periodic Damage Pipeline (DoT) & Extensible Effect Attributes
- **`processPeriodicDamage(target, tickDamage, sourceEffectType, bypassFraction = 0)`** ([`damage_engine.ts`](../frontend/src/game/engine/damage_engine.ts)):
  - Checks `isInvincible` / `isDead` first.
  - DoT ticks are mitigated by target `effectiveArmor` at `DOT_ARMOR_EFFECTIVENESS = 0.5`, reduced by any `BYPASS_ARMOR` attribute (`armorApplied = max(0, effectiveArmor) * 0.5 * (1 - bypass)`), with a minimum floor of `1` damage (`deals no poise damage`).
  - Emits `"-${damage}"` in orange (`0xf97316`) and flashes `0xf97316`.
- **`EffectAttribute` Discriminated Union** ([`phenomenon_types.ts`](../frontend/src/types/phenomenon_types.ts), persisted in `public.effects.attributes` jsonb via migration `20261011000000_add_effect_attributes.sql` and editable on `/admin_dashboard/effects`):
  - `BYPASS_ARMOR`: `{ type: 'BYPASS_ARMOR', fraction: number }` (`0..1` share of armor ignored).
  - `PUSH_PULL`: `{ type: 'PUSH_PULL', mode: 'PUSH' | 'PULL', origin: 'PHENO_CENTER' | 'ACTIVATION_CENTER', strengthTilesPerSec: number }`. Every `10Hz` tick, `StatusEffectManager.applyTickAttributes` computes the direction vector per target from the live `originContext` (`phenoCenter` tracking the spell vs `activationCenter` frozen at cast origin) and invokes `entity.applyForce(vxPx, vyPx, dtSec)` (with pull speed clamped so targets never overshoot the origin).

### C. Status Effect Manager (`status_effect_manager.ts`)
- **`attachEffect(entity, payload)`**: Invoked when a spell overlaps a target (`phenomenon.handleEntityOverlap` and `CollisionSystem` via `DamageEngine.processHit`). Refreshes `remainingTicks`, `tickDamage`, `intervalTicks`, `magnitude`, `attributes`, and `originContext` if the same `effectType` is already active (otherwise pushes a new `ActiveStatusEffect`), then calls `recalculateStats(entity)`.
- **`tickEntityEffects(entity)`** *(called at `10Hz` by `SideTrainingDummy.tick`)*:
  - When `activeEffects.length === 0` and `!isStaggered`, recovers `maxPoise * 0.05` (`5%`) poise per tick until full.
  - Decrements `remainingTicks`, increments `ticksSinceLastTrigger`, runs `applyTickAttributes(entity, effect)` (`PUSH_PULL`), and calls `DamageEngine.processPeriodicDamage` (passing `BYPASS_ARMOR` fraction) every `intervalTicks`.
  - Removes expired effects (`remainingTicks <= 0`) and calls `recalculateStats(entity)` whenever any effect expires.
- **`recalculateStats(entity)`**:
  - Aggregates active `STAT_MOD` modifiers from `baseSpeed` and `armor`:
    - `SLOW`, `CHILL`, `VORTEX_PULL`, `KNOCKBACK`: multiplies speed by `Math.max(0, 1 + mag)`.
    - `FREEZE`, `FREEZE_LOCK`, `PETRIFY`, `PETRIFY_LOCK`: zeroes speed (`speedMult = 0`).
    - `HASTE`: multiplies speed by `1 + Math.max(0, mag)`.
    - `MELT_ARMOR`, `DRENCH`: multiplies armor by `Math.max(0, 1 + mag)`.
    - `CRUSH_ARMOR`, `FORTIFY`: shifts armor flat (`flatArmorMod += mag`).
  - Updates `entity.stats.effectiveSpeed` and `entity.stats.effectiveArmor = Math.max(0, Math.round((armor + flatArmorMod) * armorMult))`.

---

## 7. Training Dummy Reference (`SideTrainingDummy.ts`)

[`SideTrainingDummy`](../frontend/src/game/entities/SideTrainingDummy.ts) implements `CombatEntity`, registers with `CollisionSystem`, defaults to `maxHp = 1000`, `maxPoise = 100`, `armor = 4`, `isInvincible = false`, renders live HP/Poise/Status badges in `TU`-derived coordinates, and steps `StatusEffectManager.tickEntityEffects(this)` every `100ms`.
