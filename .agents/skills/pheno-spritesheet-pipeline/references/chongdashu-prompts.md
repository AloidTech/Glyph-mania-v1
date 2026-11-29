# Chongdashu Prompt Templates (Adapted for Nano Banana / Glyph Mania v1)

Adapted from [`chongdashu/ai-game-spritesheets`](https://github.com/chongdashu/ai-game-spritesheets/tree/main/) to enforce identity lock, clean chroma keys, strict framing margins, and zero mixels across Nano Banana (`image-generator`) stages.

---

## Universal Prompt Rules (Never Omit)
1. **Flat Background**: Always specify `solid flat {CHROMA_COLOR} chroma key background, hexadecimal {CHROMA_HEX}, zero gradients, zero lighting falloff, zero drop shadow on the background`.
2. **Safe Framing Margin**: Specify `centered with at least 15-20% empty chroma background margin on all four sides, never cropped or touching canvas edges`.
3. **Art Style Lock**: `2D top-down/side-view pixel art game sprite, crisp 1-pixel dark ink/elemental outline, clean clustered pixel shading, zero anti-aliasing halo`.
4. **Element Palette Reference**:
   - `FIRE`: `#ef4444` crimson flame core, `#f97316` molten orange highlights, `#fff7ed` white-hot center
   - `WATER`: `#0077be` ocean blue body, `#38bdf8` aqua rim highlights, `#e0f2fe` foam crests
   - `EARTH`: `#784421` dark umber basalt, `#b45309` ochre cracks, `#d6d3d1` mineral highlights
   - `AIR`: `#d8efff` pale sky-white wind ribbons, `#7dd3fc` translucent gust streaks, `#ffffff` sharp gale edges

---

## Stage 01 — Concept / Box Art (Style Exploration)
> Use only when establishing a brand-new art direction before locking the Stage 02 anchor.

```text
Create a high-detail 2D dark-fantasy RPG concept illustration for {ASSET_NAME},
representing {ELEMENT_DESCRIPTION} in a grim arcane dungeon setting (Glyph Mania style).
Palette: {ELEMENT_PALETTE}. Emphasize silhouette readability, clear focal geometry
({SHAPE_DESCRIPTION}), and dramatic elemental energy without cluttered background scenery.
```

---

## Stage 02-A — Character South Anchor (1024×1024)
```text
Generate a 1024x1024 2D pixel art character sprite facing directly SOUTH (front view),
standing upright in a balanced neutral idle pose.
Subject: {CHARACTER_DESCRIPTION}.
Background: solid flat #FF00FF pure magenta chroma key background, completely uniform,
zero gradients, zero cast shadow on the floor.
Framing: Full body visible from head to boots, feet resting firmly on an imaginary flat ground line
at roughly 87% down the canvas, with ~13% headroom margin above the head. Crisp pixel art edges,
clean outlines, consistent 16-bit/32-bit dark fantasy RPG aesthetic.
```

---

## Stage 02-B — Phenomenon Sphere / Projectile Anchor (1024×1024)
> Target Sprite Studio Preset: `PHENOMENON` $\rightarrow$ `SPHERE` (`CENTER`, `FIT_CONTAIN`, `128×128`).
> Recommended Chroma Key: `#00FF00` (for Fire/Arcane) or `#FF00FF` (for Water/Earth/Air).

```text
Generate a 1024x1024 2D pixel art spell projectile sprite of a {ELEMENT_NAME} ORB / SPHERE:
{SPELL_VISUAL_DETAILS}.
Perspective: Crisp 2D game projectile sprite centered symmetrically around the exact midpoint
(50%, 50%) of the canvas, featuring a dense glowing core surrounded by tight swirling {ELEMENT_NAME}
wisps. Palette: {ELEMENT_PALETTE}.
Background: solid flat {CHROMA_NAME} chroma key background ({CHROMA_HEX}), completely uniform,
zero gradients, zero soft outer vignette or alpha glow bleeding into the chroma background.
Framing: Entire sphere and outer sparks contained comfortably within the center 70% of the canvas
with >= 15% clean margin on all edges. Crisp pixel clusters, high-contrast silhouette.
```

---

## Stage 02-C — Phenomenon Ring Vortex / AOE Anchor (1024×1024)
> Target Sprite Studio Preset: `PHENOMENON` $\rightarrow$ `RING_VORTEX` (`CENTER`, `FIT_CONTAIN`, `256×256`).

```text
Generate a 1024x1024 2D pixel art swirling vortex spell effect ({ELEMENT_NAME} RING VORTEX / MAELSTROM):
{SPELL_VISUAL_DETAILS}.
Geometry: Circular concentric whirlwind / arcane ring vortex viewed at a slight 3/4 isometric/game
angle or top-down radial whirl, strictly centered on (50%, 50%). Outer ring of jagged {ELEMENT_NAME}
blades/ribbons orbiting a turbulent dark eye. Palette: {ELEMENT_PALETTE}.
Background: solid flat {CHROMA_NAME} chroma key background ({CHROMA_HEX}), completely uniform,
zero semitransparent fog bleeding onto the backdrop.
Framing: Occupies ~80% of canvas width and height with crisp hard pixel edges and >= 10% empty
border on every side.
```

---

## Stage 02-D — Phenomenon Spear / Lance Ray Anchor (1024×1024)
> Target Sprite Studio Preset: `PHENOMENON` $\rightarrow$ `LANCE_RAY` (`CENTER`, `FIT_WIDTH`, `256×256`, facing **EAST** $\rightarrow$).

```text
Generate a 1024x1024 2D pixel art directional spell projectile: a {ELEMENT_NAME} SPEAR / LANCE RAY
{SPELL_VISUAL_DETAILS}.
Orientation: Strictly horizontal, pointing RIGHT (EAST, 0 degrees), centered along the vertical
midpoint (Y = 50%). Razor-sharp piercing tip on the right side, dense glowing shaft and trailing
elemental tail fins toward the left side. Palette: {ELEMENT_PALETTE}.
Background: solid flat {CHROMA_NAME} chroma key background ({CHROMA_HEX}), completely uniform,
zero gradients or cast shadows.
Framing: Spans horizontally across ~85% of the canvas width with clean empty chroma margin on both
left and right tips so nothing touches the border. Crisp hard pixel-art silhouette.
```

---

## Stage 02-E — Phenomenon Stationary Wall / Eruption Anchor (1024×1024)
> Target Sprite Studio Preset: `PHENOMENON` $\rightarrow$ `STATIONARY` (`BASELINE`, `FIT_CONTAIN`, `256×256`).

```text
Generate a 1024x1024 2D pixel art stationary spell obstacle / zone effect: {ELEMENT_NAME} BARRIER WALL
or ERUPTING PILLAR ({SPELL_VISUAL_DETAILS}).
Framing: Side-view game barrier rising upward from a flat bottom ground baseline (~10% above bottom
edge), flat-bottomed rune/magma/crystal/water base anchored evenly, towering upward to ~80% height
with clean empty headroom above. Palette: {ELEMENT_PALETTE}.
Background: solid flat {CHROMA_NAME} chroma key background ({CHROMA_HEX}), uniform, hard pixel-art edges.
```

---

## Stage 02-F — Item / Prop Anchor (1024×1024)
> Target Sprite Studio Preset: `ITEM` (`CENTER`, `FIT_CONTAIN`, `128×128`, Hard Alpha Snap ON).

```text
Generate a 1024x1024 2D pixel art game item icon / prop: {ITEM_DESCRIPTION}.
Style: Clean dark-fantasy RPG inventory/world item icon, crisp dark outer pixel outline, readable at
small sizes (64x64 / 128x128), zero cast shadow on the backdrop.
Background: solid flat {CHROMA_NAME} chroma key background ({CHROMA_HEX}), completely uniform.
Framing: Strictly centered at (50%, 50%) occupying ~75% of the canvas with >= 12% clean border margin.
```

---

## Stage 03 — Neutral Anchor Reset (Artifact / Blur Cleanup)
> Pass the noisy Stage 02 image as reference when Nano Banana adds soft glow halos, background shadows, or cropped sparks.

```text
Clean up and redraw the attached reference sprite strictly adhering to crisp 2D pixel art rules:
1. Keep the exact silhouette, colors, pose, and proportions of the reference object/spell.
2. Replace the entire background with 100% flat uniform {CHROMA_NAME} ({CHROMA_HEX}), eliminating
   all semi-transparent outer haze, ambient occlusion, ground shadows, or soft glow gradients.
3. Sharpen all exterior edges into crisp hard pixel clusters with clean outlines and pull any
   edge-touching pixels inside a 15% safety margin on all four sides.
```

---

## Stage 04 — Directional / Lifecycle Variant Anchors
> Pass the approved Stage 02 Anchor as reference image.

- **Character West / North** (`East` obtained by `Flip H` in Sprite Studio):
  ```text
  Using the attached South anchor character as an exact model sheet (identical outfit, proportions,
  height, palette, and pixel scale), draw the same character facing directly {DIRECTION} (LEFT profile
  for WEST / back view for NORTH) in the same neutral upright pose on a solid flat #FF00FF magenta
  background, aligned to the exact same foot ground baseline and headroom.
  ```
- **Phenomenon Phase Keys (Spawn $\rightarrow$ Peak $\rightarrow$ Burst)**:
  ```text
  Using the attached Phenomenon anchor as an exact style, palette, and scale reference, generate
  the {PHASE_NAME} keyframe (e.g., initial condensing spark / full intensity peak / outward dissipation
  burst) centered on the exact same (50%, 50%) midpoint on solid flat {CHROMA_HEX} chroma background.
  ```

---

## Stage 06 / 07 — Structured Animation Grid Sprite Sheets

### 06/07-A: Character 10-Frame Action/Idle Grid (`5 cols × 2 rows`)
```text
Using the attached anchor character sprite as the exact visual model sheet, generate a crisp
10-frame 2D pixel-art animation spritesheet arranged in a strict uniform 5 columns x 2 rows grid
(Row 1: Frames 1-5 left-to-right, Row 2: Frames 6-10 left-to-right).
Animation: {ACTION_NAME} (subtle breathing idle / cast spell / slash attack / jump cycle).
Rules:
- Maintain identical character height, head-to-foot ratio, colors, and facing direction in every cell.
- Center every frame cleanly inside its own 1/5th x 1/2 grid cell with zero overlap between adjacent cells.
- Background across the entire sheet: uniform solid flat #FF00FF magenta, zero grid lines or borders drawn.
```

### 06/07-B: Phenomenon Looping Animation Grid (`4 cols × 2 rows` = 8 frames, or `5 cols × 2 rows` = 10 frames)
```text
Using the attached {ELEMENT_NAME} {SHAPE_TYPE} anchor sprite as the exact style and palette reference,
generate a seamless looping {FRAME_COUNT}-frame 2D pixel-art spell VFX animation spritesheet arranged in
a strict uniform {COLS} columns x {ROWS} rows invisible grid (ordered left-to-right, top-to-bottom).
Animation sequence: {ANIMATION_DESCRIPTION} (e.g., continuous pulsing & swirling energy loop for frames 1-8
so Frame {FRAME_COUNT} loops seamlessly back into Frame 1).
Orientation & Alignment:
- {ORIENTATION_RULE: e.g., centered radial sphere / swirling concentric vortex / strictly horizontal pointing EAST / anchored to bottom cell baseline}.
- Every frame must fit completely inside its uniform grid cell with generous padding so particles never
  cross cell boundaries or touch neighbors.
- Background: uniform solid flat {CHROMA_NAME} ({CHROMA_HEX}), NO visible grid lines, NO frame numbers,
  NO soft translucent glow bleeding across cells. Crisp hard pixel-art sprite styling throughout.
```

### 06/07-C: Multi-Item Collection Sheet (`3 cols × 3 rows` or `4 cols × 4 rows`)
```text
Generate a uniform {COLS}x{ROWS} grid sheet of {ITEM_COUNT} distinct 2D pixel-art RPG items/props:
{LIST_OF_ITEMS_BY_CELL}.
Every item must share a cohesive dark-fantasy pixel art palette and 1px outline weight, be centered
cleanly inside its equal grid cell with zero overlap and zero text labels, on a uniform solid
flat {CHROMA_NAME} ({CHROMA_HEX}) background.
```
