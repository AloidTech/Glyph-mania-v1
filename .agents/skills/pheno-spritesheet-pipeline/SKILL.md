---
name: pheno-spritesheet-pipeline
description: >-
  Generate and preprocess game-ready 2D pixel-art sprite sheets and anchors for
  Glyph Mania v1 (Phenomena, Items, and Characters) by combining the
  chongdashu/ai-game-spritesheets multi-stage anchor methodology with the
  image-generator (Nano Banana) subagent, automated Node/sharp preprocessing, and
  interactive fine-tuning in Sprite Studio (/admin_dashboard/sprites).
  Trigger whenever asked to generate, design, or preprocess phenomenon spell
  spritesheets (Sphere, Ring Vortex, Spear/Lance, Stationary Wall/Zone), item
  icons, or character sprite sheets.
---

# Phenomenon & Sprite Sheet Pipeline (Nano Banana + Sprite Studio)

This skill implements an end-to-end 2D pixel-art generation and preprocessing pipeline adapted from [`chongdashu/ai-game-spritesheets`](https://github.com/chongdashu/ai-game-spritesheets/tree/main/) for **Glyph Mania v1**, built around **Nano Banana** (`image-generator` subagent) and paired with the expanded **Sprite Studio** (`/admin_dashboard/sprites`).

---

## Target Directory Conventions

Always place finished runtime assets into the canonical domain folders in `frontend/public/sprites/`:

| Category | Phenomenon Shape / Subtype | Runtime Output Directory | Filename Pattern |
|---|---|---|---|
| **Phenomenon** | `SPHERE`, `RING_VORTEX`, `LANCE_RAY`, `WALL` (`activation`, `stationary`, `projectile` variants) | `frontend/public/sprites/phenomena/` | `<element>_<shape>_<variant>_spritesheet.png` + `_config.json` |
| **Item / Prop** | Single items, scrolls, drops, UI icons | `frontend/public/sprites/items/` | `<item_id>.png` or `<pack>_spritesheet.png` |
| **Character** | `alex` or NPCs (`idle`, `walk`, `attack`, `jump`) | `frontend/public/sprites/characters/<name>/` | `<name>_<action>_spritesheet.png` + `_config.json` |
| **Anchors / WIP** | Unprocessed or intermediate `1024×1024` masters | `.../anchors/` | `<prefix>_anchor.png` |

> **Tri-Variant Rule:** Every Phenomenon (`ELEMENT` × `SHAPE`, including `WALL` tied to `compress`) requires **three** runtime sprite sheets:
> - **`activation`**: 4-frame formation/ignite animation played once on spawn (`--preserve-relative-scale true` keeps growth from spark to full silhouette; e.g. `fire_sphere_activation_spritesheet.png`)
> - **`stationary`**: 8-frame anchored zone, hovering orb, horizontal East-facing swirling vortex funnel, or fortress monolith loop (e.g. `fire_sphere_stationary_spritesheet.png`)
> - **`projectile`**: 8-frame East-facing (`DEFAULT_PROJECTILE_DIRECTION = 'east'`) traveling loop with motion wake/trail & swept outlines (`fire_sphere_projectile_spritesheet.png`, `fire_ring_vortex_projectile_spritesheet.png`, `earth_wall_projectile_spritesheet.png`)
>
> **Canonical Path Helpers:** See [assetPaths.ts](file:///c:/GitHub/Glyph%20mania%20v1/frontend/src/lib/sprites/assetPaths.ts) (`getPhenomenonSpriteSheetPath`, `getPhenomenonSpriteConfigPath`, `getItemSpritePath`, `CHARACTER_SPRITES`).

---

## Step 1: Identify Asset Contract & Anti-Spill Chroma Key

1. **Identify Category, Shape & Behavior Variant**:
   - **Phenomenon (`PHENOMENON`)**: Determine element (`FIRE`, `WATER`, `EARTH`, `AIR`), form shape (`SPHERE`, `RING_VORTEX` horizontal East-facing vortex funnel tube, `LANCE_RAY`, or `WALL`), and variant (`activation` 4f, `stationary` 8f, or `projectile` 8f facing **East**). For `activation` sheets pass `--preserve-relative-scale true`; for horizontal streaking `SPHERE` projectiles use `--shape SPHERE_PROJECTILE`.
   - **Item (`ITEM`)**: Determine prop/scroll identity and target size (`128×128` default, Hard Alpha Snap ON).
   - **Character (`CHARACTER`)**: Determine action state (`idle`, `walk`, `jump`, `attack`, `place`) and foot baseline.
2. **Match Element Colors** (from [20261001160000_phenomenon_engine.sql](file:///c:/GitHub/Glyph%20mania%20v1/backend/supabase/migrations/20261001160000_phenomenon_engine.sql)):
   - **FIRE**: Primary `#ef4444`, Secondary `#f97316`
   - **WATER**: Primary `#0077be`, Secondary `#0066aa`
   - **EARTH**: Primary `#784421`, Secondary `#8b5a2b`
   - **AIR**: Primary `#d8efff`, Secondary `#e0f2fe`
3. **Select Anti-Spill Chroma Key Background**:
   - Default background: solid flat `#FF00FF` (Pure Magenta).
   - **Rule of Thumb**: Never pick a chroma color that shares hue with the sprite.
     - For **Fire / Pink / Crimson / Arcane** assets (or dark reddish purples): use solid flat **`#00FF00` (Pure Green)** or **`#00FFFF` (Cyan)** so chroma removal never eats into red-magenta ember edges.
     - For **Earth / Nature / Poison / Green** assets: use solid flat **`#FF00FF` (Pure Magenta)**.
     - For **Water / Air / Ice / Cyan** assets: use solid flat **`#FF00FF` (Pure Magenta)**.

---

## Step 2: Multi-Stage Generation via `image-generator` (Nano Banana)

Never try to generate an entire multi-direction or complex spell cycle blindly without an anchor. Follow the structured `chongdashu` stages using the templates in [chongdashu-prompts.md](./references/chongdashu-prompts.md):

1. **Stage 1 (`02-anchor`) — Canonical 1024×1024 Master Anchor**:
   - Invoke the `image-generator` subagent with Template `02-*` tailored to the category (`02-B` Sphere, `02-C` Ring Vortex, `02-D` Spear/Lance Ray facing East, `02-E` Stationary Wall, or `02-F` Item).
   - Enforce a **strict flat chroma background**, crisp 2D pixel-art outlines, zero shadows cast on the floor/backdrop, and a **15–20% margin** inside the `1024×1024` canvas.
   - Save raw master anchor under an `anchors/` folder (or conversation artifact scratch if staging first).
2. **Stage 2 (`03 / 04-variants`) — Optional Cleanup or Directional/Phase Keys**:
   - If the anchor contains stray sparks overlapping the frame boundary or unwanted background gradients, run a **Template `03` Neutral Reset** pass referencing the Stage 1 image.
   - For multi-angle characters or multi-phase phenomena (e.g., Charge $\rightarrow$ Active Loop $\rightarrow$ Dissipation), pass the Stage 1 anchor as a reference image to `image-generator`.
   - For symmetric East/West assets, generate West and mirror horizontally (`Flip H` in Sprite Studio) rather than regenerating.
3. **Stage 3 (`06 / 07-spritesheet`) — Uniform Grid Animation Sheet**:
   - Invoke `image-generator` passing the Stage 1/2 anchor(s) as visual reference and request a **uniform grid**:
     - **Phenomena (`SPHERE`, `RING_VORTEX`, `LANCE_RAY` in `projectile` or `stationary` variants)**: Frame count is **not hardcoded** — choose the grid density that matches your animation smoothness and Nano Banana's square `1024×1024` canvas:
       - `2 cols × 2 rows` = **4 frames** (`512×512` raw cell each — highest pixel fidelity per frame, ideal for quick prototyping or crisp `128×128` projectiles)
       - `3 cols × 3 rows` = **8 frames** (`--limit 8`) or **9 frames** (`341×341` raw cell each — balanced 1:1 square cells with smoother 8-frame loops at 10 FPS)
       - `4 cols × 4 rows` = **12–16 frames** (`256×256` raw cell each — long multi-phase ignite/loop/dissipate sheets)
       - Rectangular strips/grids (`4×2` = 8 frames, `5×2` = 10 frames) also work, though square grids (`2×2`, `3×3`, `4×4`) prevent horizontal/vertical cell stretching on Nano Banana's `1:1` output canvas.
     - **Item Collections**: Request a **9-item (`3×3`)** or **16-item (`4×4`)** centered icon grid on solid `#FF00FF` or `#00FF00`.

---

## Step 3: Automated & Interactive Preprocessing (`08-normalization`)

Run the bundled CLI preprocessor first so raw Nano Banana sheets are immediately sliced, chroma-keyed, centered/baseline-aligned, downscaled with Nearest-Neighbor, and saved into `frontend/public/sprites/`:

```bash
node .agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs \
  --input "<path-to-raw-grid.png>" \
  --output-dir "frontend/public/sprites/phenomena" \
  --name "fire_sphere" \
  --category PHENOMENON \
  --shape SPHERE \
  --cols 4 \
  --rows 2 \
  --chroma auto \
  --size 128
```

Check [studio-preprocessing-guide.md](./references/studio-preprocessing-guide.md) for recommended flags per category and shape.

---

## Step 4: Fine-Tuning & Visual Verification in Sprite Studio

After automated preprocessing (or whenever a raw AI sheet needs interactive surgical cleanup):

1. Open **Sprite Studio** at **`/admin_dashboard/sprites`** in the app.
2. Select the matching **Workflow Mode** (`Character`, `Phenomenon (Spell / VFX)` + Shape preset, `Item / Prop`, or `General Sprite`) and set the **Export Prefix** (e.g., `fire_sphere`, `water_ring_vortex`, `earth_lance_ray`, `item_scroll`).
3. Click **Import Sheet** $\rightarrow$ select **Grid**, set exact `Cols × Rows` (e.g., `4×2` or `5×2`), verify cut boxes (or switch to **Auto-Detect Gaps** for irregular item grids), and import into anchor slots.
4. Use the **Eyedropper** tool in **Raw Input** view if Nano Banana shifted the chroma tint slightly, then tune:
   - **Color Distance Tolerance** (`45–70`) & **Clean up edges** (`1–3 px`)
   - **Scale Fit Mode** (`Fit Contain` for Sphere/Vortex/Item; `Fit Width` + `Rotate 90°` if needed to orient `LANCE_RAY` pointing East; `Fit Height` + `Foot Baseline` for Characters)
   - **Hard Alpha Pixel Snap (0 / 255)** for crisp item and pixel-art outlines
5. Switch to **Anim Preview** and test playback at **10 FPS** (the Phenomenon Engine's 10Hz discrete tick rate) or toggle **1024 Anchor** Guides to check the center reticle, collision radius ring, or directional lance vector.
6. Export via **Export Sheet + JSON** (or **Export Individual PNGs** for multi-item packs) into `frontend/public/sprites/phenomena/` or `frontend/public/sprites/items/`.
