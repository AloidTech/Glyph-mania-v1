# Sprite Studio & CLI Preprocessing Parameter Reference

Use this guide to map generated assets from Nano Banana (`image-generator`) to exact settings in the automated CLI preprocessor (`scripts/preprocess-spritesheet.mjs`) and the interactive **Sprite Studio** (`/admin_dashboard/sprites`).

---

## 1. Preset Matrix by Asset Type & Phenomenon Shape

| Asset Type / Shape | Category Mode | Scale Fit Mode | Vertical Align | Center Calc Mode | Output Size | Hard Alpha Snap | Phaser Origin (`x, y`) | Recommended Hitbox |
|---|---|---|---|---|---|---|---|---|
| **Character** (`idle`, `walk`, `attack`, `jump`) | `CHARACTER` | `FIT_HEIGHT` | `BASELINE` (`13%` bottom) | `TORSO_SPINE` | `256×256` | `OFF` | `(0.50, 0.87)` | Foot-aligned Box (`setSize` + `setOffset`) |
| **Phenomenon: `SPHERE`** | `PHENOMENON` | `FIT_CONTAIN` | `CENTER` (`50%`) | `CENTER_OF_MASS` | `128×128` | Optional | `(0.50, 0.50)` | Circle (`setCircle`) centered on sprite |
| **Phenomenon: `RING_VORTEX`** | `PHENOMENON` | `FIT_CONTAIN` | `CENTER` (`50%`) | `BOUNDING_BOX` | `256×256` | `OFF` | `(0.50, 0.50)` | Circle (`setCircle`) covering AOE ring |
| **Phenomenon: `LANCE_RAY`** (Spear/Beam) | `PHENOMENON` | `FIT_WIDTH` | `CENTER` (`50%`) | `BOUNDING_BOX` | `256×256` | Optional | `(0.20, 0.50)` | Directional Beam Box pointing East (`0°`) |
| **Phenomenon: `STATIONARY`** (Wall/Eruption) | `PHENOMENON` | `FIT_CONTAIN` | `BASELINE` (`10%` bottom) | `BOUNDING_BOX` | `256×256` | `OFF` | `(0.50, 0.90)` | Centered bottom-anchored Box |
| **Item / Prop** | `ITEM` | `FIT_CONTAIN` | `CENTER` (`50%`) | `BOUNDING_BOX` | `128×128` (or `64×64`) | **`ON`** (`cutoff 128`) | `(0.50, 0.50)` | Centered Pickup Box |
| **General Sprite** | `GENERAL` | `FIT_CONTAIN` | `CENTER` (`50%`) | `BOUNDING_BOX` | `256×256` | Optional | `(0.50, 0.50)` | Centered Box |

---

## 2. Automated CLI Preprocessor Examples

### Fire Sphere Projectile (`4×2` grid -> `128×128` horizontal strip)
```bash
node .agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs \
  --input "path/to/raw_fire_sphere_grid.png" \
  --output-dir "frontend/public/sprites/phenomena" \
  --name "fire_sphere" \
  --category PHENOMENON \
  --shape SPHERE \
  --cols 4 \
  --rows 2 \
  --chroma auto \
  --tolerance 60 \
  --clean-edges 2 \
  --size 128
```

### Water Ring Vortex AOE (`5×2` grid -> `256×256` horizontal strip)
```bash
node .agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs \
  --input "path/to/raw_water_vortex_5x2.png" \
  --output-dir "frontend/public/sprites/phenomena" \
  --name "water_ring_vortex" \
  --category PHENOMENON \
  --shape RING_VORTEX \
  --cols 5 \
  --rows 2 \
  --chroma "#FF00FF" \
  --tolerance 55 \
  --clean-edges 2 \
  --size 256
```

### Earth Spear / Lance Ray (`4×2` grid -> `256×256` East-aligned strip)
```bash
node .agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs \
  --input "path/to/raw_earth_lance_4x2.png" \
  --output-dir "frontend/public/sprites/phenomena" \
  --name "earth_lance_ray" \
  --category PHENOMENON \
  --shape LANCE_RAY \
  --cols 4 \
  --rows 2 \
  --chroma auto \
  --size 256
```

### Item / Prop Collection Grid (`3×3` grid -> individual `128×128` PNGs + sheet)
```bash
node .agents/skills/pheno-spritesheet-pipeline/scripts/preprocess-spritesheet.mjs \
  --input "path/to/raw_items_3x3.png" \
  --output-dir "frontend/public/sprites/items" \
  --name "arcane_consumables" \
  --category ITEM \
  --cols 3 \
  --rows 3 \
  --chroma auto \
  --alpha-snap true \
  --export-individual true \
  --size 128
```

---

## 3. Troubleshooting Common AI Sprite Issues in Sprite Studio

| Symptom | Root Cause | Fix in Sprite Studio (`/admin_dashboard/sprites`) |
|---|---|---|
| **Pink/Green Halo on Edges** | Compression fringes near chroma background | Turn up **Clean up edges** to `2–3 px`, increase **Tolerance** slightly, or enable **Hard Alpha Pixel Snap** (`128–160`). |
| **Fire Core Eaten Away** | Used `#FF00FF` chroma behind magenta-tinted fire | Switch prompt to `#00FF00` green chroma key, or click **Eyedropper** in `Raw Input` view to sample exact corner backdrop hue and lower Tolerance. |
| **Wide Spear/Lance Gets Clipped** | Scaled with `Fit Height` on a wide horizontal weapon | Switch **Scale Fit Mode** to **`Fit Width`** or **`Fit Contain`** (automatically set by the `LANCE_RAY` preset). |
| **Spear Points North/Up Instead of East** | AI generated vertical spear instead of horizontal | Click **Rotate (90°)** in Section 3 (`Transform, Eyedropper & Output Size`) until tip points **East** (`0°`). |
| **Item Icons Shrink Too Small Inside Cell** | Multi-item grid cell has varied padding | Use **Import Sheet** -> fine-tune individual tile X/Y/W/H crops, or increase **Target Fill Size** to `80–85%` in **Item / Prop** mode. |
| **Stationary Wall Floats Above Floor** | Aligned with `CENTER` instead of `BASELINE` | Set **Vertical Alignment Anchor** to **`Foot Baseline`** (`Bottom Margin = 8–10%`). |
