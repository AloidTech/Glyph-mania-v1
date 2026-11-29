# Phenomenon & Sprite Sheet Pipeline System Documentation

> Architecture, asset organization, dual-behavior (`stationary` + `projectile`) naming contract, generation pipeline, Sprite Studio preprocessing, and Phaser 3 runtime integration for **Glyph Mania v1**.

---

## 1. System Overview & Pipeline Architecture

The sprite pipeline turns `1024×1024` AI-generated pixel-art concepts from **Nano Banana** (`image-generator` subagent) into normalized, transparent, game-ready Phaser 3 sprite sheets with companion collision/origin metadata (`*_spritesheet_config.json`). It adapts the multi-stage anchor methodology of [`chongdashu/ai-game-spritesheets`](https://github.com/chongdashu/ai-game-spritesheets/tree/main/) to prevent frame-to-frame drift and background halo artifacts.

```mermaid
flowchart LR
    S1["Stage 1: Master Anchor (1024x1024, Anti-Spill Chroma)"] --> S2["Stage 2: Optional Reset or Phase Keys"]
    S2 --> S3["Stage 3: Uniform Animation Grid (2x2, 3x3, 4x2, 5x2)"]
    S3 -->|"Saved as raw master"| ANCH["frontend/public/sprites/<domain>/anchors/"]
    ANCH -->|"Automated CLI"| CLI["preprocess-spritesheet.mjs (Node + sharp)"]
    ANCH -->|"Interactive UI fine-tuning"| STUDIO["Sprite Studio (/admin_dashboard/sprites)"]
    CLI --> OUT["frontend/public/sprites/<domain>/<name>_spritesheet.png + _config.json"]
    STUDIO --> OUT
    OUT --> REG["assetPaths.ts (getPhenomenonSpriteSheetPath / Config)"]
    REG --> GAME["Phaser Scene & Phenomenon Entities (10Hz Tick + Loop Anim)"]
```

---

## 2. Directory Organization & Asset Registry

All sprite assets are strictly separated between **runtime assets** (loaded by Vite/Phaser) and **source masters (`anchors/`)** (unprocessed 1024×1024 anchors and raw multi-cell AI grids).

```text
frontend/public/sprites/
├── characters/
│   └── alex/
│       ├── alex_directional_spritesheet.png          # Runtime character sheets + *_config.json
│       ├── alex_walking_spritesheet_v2.png
│       └── anchors/                                  # Raw 8-dir PNGs & idle WIP strips
│           ├── alex_pixel_*.png
│           └── idle/
├── phenomena/
│   ├── anchors/                                      # Raw 1024x1024 spell anchors & unprocessed grids
│   │   ├── fire_sphere_anchor.png
│   │   └── fire_sphere_raw_grid.png
│   ├── fire_sphere_projectile_spritesheet.png        # Traveling projectile sprite sheet
│   ├── fire_sphere_projectile_spritesheet_config.json
│   ├── fire_sphere_stationary_spritesheet.png        # Stationary orb/zone sprite sheet
│   └── fire_sphere_stationary_spritesheet_config.json
└── items/
    └── anchors/                                      # Raw item grids before slicing
```

Path resolution in TypeScript is centralized in [`frontend/src/lib/sprites/assetPaths.ts`](file:///c:/GitHub/Glyph%20mania%20v1/frontend/src/lib/sprites/assetPaths.ts):
- `getPhenomenonSpriteSheetPath(element, shapeType, behavior)` -> `/sprites/phenomena/<element>_<shape>_<behavior>_spritesheet.png`
- `getPhenomenonSpriteConfigPath(element, shapeType, behavior)` -> `/sprites/phenomena/<element>_<shape>_<behavior>_spritesheet_config.json`
- `getItemSpritePath(itemId)` -> `/sprites/items/<item_id>.png`
- `CHARACTER_SPRITES.ALEX.*` -> `/sprites/characters/alex/...`

---

## 3. Tri-Variant Phenomenon Contract (`activation` + `stationary` + `projectile`)

In Glyph Mania's spell architecture ([`phenomenon_types.ts`](file:///c:/GitHub/Glyph%20mania%20v1/frontend/src/types/phenomenon_types.ts)), a glyph combines three independent sigils:

1. **Effector (Element)**: `FIRE`, `WATER`, `EARTH`, `AIR`
2. **Form (Shape)**: `SPHERE` (`condense`), `RING_VORTEX` (`whirl` — horizontal East-facing swirling vortex funnel tube), `LANCE_RAY` (`dash`), `WALL` (`compress`)
3. **Position (Behavior / Movement)**: `STATIONARY` (`anchorPoint` + `directionVector`) vs. `LINEAR_PROJECTILE` (`speed` + `directionVector`, default heading `DEFAULT_PROJECTILE_DIRECTION = 'east'` in [`projectile_config.ts`](file:///c:/GitHub/Glyph%20mania%20v1/frontend/src/game/config/projectile_config.ts))

Every element × shape pair uses **three** runtime sprite sheets:

- **`activation` (`<element>_<shape>_activation_spritesheet.png`, 4 frames @ 10Hz)**: Progressive spawn/condensation sequence played once via `${key}_activation_once` before transitioning into the active loop (`--preserve-relative-scale true` preserves relative scale growth from spark to full form).
- **`projectile` (`<element>_<shape>_projectile_spritesheet.png`, 8 frames facing East)**: Distinct dynamic motion silhouette — trailing comet wake & compressed bow outline for Spheres, horizontal East-leading funnel mouth with Westward slipstream wake ribbons for Vortices, bow-shockwave spear for Lance Rays, and forward-surging battering rampart wave for Walls.
- **`stationary` (`<element>_<shape>_stationary_spritesheet.png`, 8 frames)**: Self-contained hovering singularity, horizontal East-facing swirling vortex funnel (rotated at runtime by `phenomenon.directionVector`), poised turret lance, or bottom-anchored defensive wall monolith.

### Full Phenomenon Asset Matrix (`4 Elements × 4 Shapes × 3 Variants = 48 Sheets`)

| Element | Form Shape (`formType`) | Variant (`activation` 4f / `stationary` 8f / `projectile` 8f) | Frame Size | Origin `(x, y)` | Hitbox Shape |
|---|---|---|---|---|---|
| `FIRE` | `SPHERE` (`condense`) | `fire_sphere_{activation,stationary,projectile}` | `128×128` | `(0.5, 0.5)` / Proj `(0.65, 0.5)` | `CIRCLE` |
| `FIRE` | `RING_VORTEX` (`whirl`) | `fire_ring_vortex_{activation,stationary,projectile}` | `256×256` | `(0.5, 0.5)` / Proj `(0.58, 0.5)` | `TUBE_BOX` |
| `FIRE` | `LANCE_RAY` (`dash`) | `fire_lance_ray_{activation,stationary,projectile}` | `256×256` | `(0.5, 0.5)` / Proj `(0.60, 0.5)` | `DIRECTIONAL_BEAM_BOX` |
| `FIRE` | `WALL` (`compress`) | `fire_wall_{activation,stationary,projectile}` | `256×256` | `(0.5, 0.90)` | `CENTERED_BOX` |
| `WATER` / `EARTH` / `AIR` | `SPHERE`, `RING_VORTEX`, `LANCE_RAY`, `WALL` | `<elem>_<shape>_{activation,stationary,projectile}` | Same per shape | Same per shape | Same per shape |

> **Crisp Pixel Art & Orientation:** Phaser initializes with `pixelArt: true`, `roundPixels: true`, and `antialias: false` in [`config.ts`](file:///c:/GitHub/Glyph%20mania%20v1/frontend/src/game/config.ts), keeping quantized pixel edges crisp at all zoom levels. Directional projectiles rotate/flip cleanly relative to `DEFAULT_PROJECTILE_DIRECTION = 'east'`.

---

## 4. Frame Count & Grid Density Rules

Frame count is **not fixed inside the skill** — it is controlled purely by the Stage 3 grid prompt given to Nano Banana (`image-generator`) and the matching `--cols`, `--rows`, and `--limit` arguments passed to the preprocessor/Studio.

Because Nano Banana natively generates a **`1024×1024` square canvas**, square grids preserve `1:1` cell proportions and prevent distortion:

| Grid Layout | Total Frames | Raw Cell Size (`1024×1024` master) | Best Use Case | CLI Example Flags |
|---|---|---|---|---|
| **`2 × 2`** | **4 frames** | `512 × 512 px` per cell | Fast prototyping, highest raw pixel detail per frame, tight 4-step loops (`128px` projectiles) | `--cols 2 --rows 2` |
| **`3 × 3`** | **8 frames** (`--limit 8`) or **9 frames** | `341 × 341 px` per cell | Smooth 10 FPS spell cycles with square 1:1 cells and zero cell-aspect warping | `--cols 3 --rows 3 --limit 8` |
| **`4 × 4`** | **12–16 frames** | `256 × 256 px` per cell | Multi-stage spell lifecycles (Ignition -> Active Loop -> Dissipation) or item packs | `--cols 4 --rows 4` |
| **`4 × 2` / `5 × 2`** | **8 or 10 frames** | Wide rectangular strips | Wide horizontal beams (`LANCE_RAY`) or when generated natively in wide grids | `--cols 4 --rows 2` |

> **Tip:** Both the CLI (`--cols`, `--rows`, `--limit`) and Sprite Studio's **Import Sheet** modal accept any arbitrary grid size or horizontal/vertical strip without code changes.

---

## 5. Anti-Spill Chroma Key & 6-Stage Pixel Processing Pipeline

Both the browser processor ([`spriteProcessor.ts`](file:///c:/GitHub/Glyph%20mania%20v1/frontend/src/lib/sprites/spriteProcessor.ts)) and CLI script ([`preprocess-spritesheet.mjs`](file:///c:/GitHub/Glyph%20mania%20v1/.agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs)) execute identical pixel normalization steps:

1. **Anti-Spill Chroma Selection**:
   - **Pure Green (`#00FF00`)** -> `FIRE`, crimson, pink, or arcane purple spells (prevents erosion of red/magenta highlights).
   - **Pure Magenta (`#FF00FF`)** -> `WATER`, `EARTH`, `AIR`, green/poison, or cyan spells.
2. **Global Color Distance + Feathering**: Clears background pixels within Euclidean RGB distance `tolerance` (`45–65`), smoothing transitions within `smoothness`.
3. **Perimeter BFS Flood-Fill**: Flood-fills from all 4 outer edges (`maxBorderDist >= 60`) to eliminate uneven compression patches around JPEG-generated sprites while sparing interior highlights.
4. **Morphological Edge Erosion & Channel Despill**: Erodes semi-transparent fringe pixels along outer silhouettes (`cleanUpEdges = 1..3`) and neutralizes green/magenta spill on remaining 1px border pixels.
5. **Category-Aware Normalization (`1024×1024` Master)**:
   - Measures bounds using `TORSO_SPINE` (characters), `CENTER_OF_MASS` (spheres), or `BOUNDING_BOX` (vortices, lances, items).
   - Scales uniformly (`FIT_CONTAIN`, `FIT_WIDTH`, `FIT_HEIGHT`, or `NONE_1TO1`) and aligns to `CENTER` or `BASELINE`.
6. **Nearest-Neighbor Downscale & Sheet Packing**:
   - Downscales crisp `1024×1024` frames via `imageSmoothingEnabled = false` / `kernel: 'nearest'` to `128×128` or `256×256` logical pixels.
   - Optional **Hard Alpha Snap** forces alpha to binary `0` or `255` for crisp 16-bit outlines.
   - Packs into `HORIZONTAL_STRIP`, `VERTICAL_STRIP`, or `PACKED_GRID` and generates `*_spritesheet_config.json`.

---

## 6. Generated Config Schema & Runtime Phenomenon Binding

Every exported asset writes `<name>_spritesheet_config.json`:

```json
{
  "texture": "fire_sphere_projectile",
  "assetCategory": "PHENOMENON",
  "phenomenonShape": "SPHERE",
  "layout": "HORIZONTAL_STRIP",
  "cols": 4,
  "rows": 1,
  "frameWidth": 128,
  "frameHeight": 128,
  "totalFrames": 4,
  "origin": { "x": 0.5, "y": 0.5 },
  "phaserLoadCode": "this.load.spritesheet('fire_sphere_projectile', '/sprites/phenomena/fire_sphere_projectile_spritesheet.png', { frameWidth: 128, frameHeight: 128, margin: 0, spacing: 0 });",
  "padding": {
    "hitboxRecommendation": {
      "type": "CIRCLE",
      "circleRadius": 39,
      "offsetX": 25,
      "offsetY": 25,
      "phaserSnippet": "this.sprite.setOrigin(0.5, 0.5); this.sprite.body.setCircle(39, 25, 25);"
    }
  },
  "frames": [ ... ]
}
```

At runtime, a Phaser Phenomenon renderer binds directly from `IPhenomenonBlueprint`:
- `behavior = blueprint.movement.type === 'STATIONARY' ? 'stationary' : 'projectile'`
- `textureKey = "${elementId.toLowerCase()}_${shapeType.toLowerCase()}_${behavior}"`
- Reads `origin` and `hitboxRecommendation` from the config JSON, rotates directional `LANCE_RAY` sprites along `Math.atan2(dir.y, dir.x)` (since Studio anchors them facing East `0°`), and steps frames in sync with the 10Hz tick loop (`frameRate: 10`).

---

## 7. Quick Reference Commands & Guides

- Skill Definition: [`.agents/skills/pheno-spritesheet-pipeline/SKILL.md`](file:///c:/GitHub/Glyph%20mania%20v1/.agents/skills/pheno-spritesheet-pipeline/SKILL.md)
- Prompt Templates: [`.agents/skills/pheno-spritesheet-pipeline/references/chongdashu-prompts.md`](file:///c:/GitHub/Glyph%20mania%20v1/.agents/skills/pheno-spritesheet-pipeline/references/chongdashu-prompts.md)
- Studio Preset Guide: [`.agents/skills/pheno-spritesheet-pipeline/references/studio-preprocessing-guide.md`](file:///c:/GitHub/Glyph%20mania%20v1/.agents/skills/pheno-spritesheet-pipeline/references/studio-preprocessing-guide.md)
- CLI Preprocessor: [`.agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs`](file:///c:/GitHub/Glyph%20mania%20v1/.agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs)
- Sprite Studio UI: `/admin_dashboard/sprites` ([`SpriteStudioPage.tsx`](file:///c:/GitHub/Glyph%20mania%20v1/frontend/src/pages/admin/SpriteStudioPage.tsx))
