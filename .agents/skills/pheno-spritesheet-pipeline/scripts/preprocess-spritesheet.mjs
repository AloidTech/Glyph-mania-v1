#!/usr/bin/env node
/**
 * @file preprocess-spritesheet.mjs
 * @description Automated CLI spritesheet slicer, chroma key remover, category-aware normalizer,
 * Nearest-Neighbor downscaler, and Phaser 3 config generator using `sharp`.
 *
 * Resolves `sharp` from `frontend/node_modules/sharp` via `createRequire`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
const frontendPkgPath = path.join(repoRoot, 'frontend', 'package.json');

let sharp;
try {
  const req = createRequire(frontendPkgPath);
  sharp = req('sharp');
} catch (err) {
  console.error('Error: Could not load "sharp" from frontend/node_modules. Run `npm --prefix frontend install` first.');
  console.error(err.message);
  process.exit(1);
}

const PHENOMENON_PRESETS = {
  SPHERE: {
    verticalAlignMode: 'CENTER',
    scaleFitMode: 'FIT_CONTAIN',
    centerCalculationMode: 'CENTER_OF_MASS',
    targetHeightPercent: 72,
    bottomBaselinePercent: 13,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 128,
    hardAlphaSnap: false,
    originX: 0.5,
    originY: 0.5,
  },
  SPHERE_PROJECTILE: {
    verticalAlignMode: 'CENTER',
    scaleFitMode: 'FIT_CONTAIN',
    centerCalculationMode: 'BOUNDING_BOX',
    targetHeightPercent: 88,
    bottomBaselinePercent: 13,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 52,
    outputLogicalSize: 128,
    hardAlphaSnap: false,
    originX: 0.65,
    originY: 0.5,
  },
  RING_VORTEX: {
    verticalAlignMode: 'CENTER',
    scaleFitMode: 'FIT_CONTAIN',
    centerCalculationMode: 'BOUNDING_BOX',
    targetHeightPercent: 84,
    bottomBaselinePercent: 13,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 256,
    hardAlphaSnap: false,
    originX: 0.5,
    originY: 0.5,
  },
  LANCE_RAY: {
    verticalAlignMode: 'CENTER',
    scaleFitMode: 'FIT_WIDTH',
    centerCalculationMode: 'BOUNDING_BOX',
    targetHeightPercent: 88,
    bottomBaselinePercent: 13,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 256,
    hardAlphaSnap: false,
    originX: 0.6,
    originY: 0.5,
  },
  WALL: {
    verticalAlignMode: 'BASELINE',
    scaleFitMode: 'FIT_CONTAIN',
    centerCalculationMode: 'BOUNDING_BOX',
    targetHeightPercent: 80,
    bottomBaselinePercent: 10,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 256,
    hardAlphaSnap: false,
    originX: 0.5,
    originY: 0.9,
  },
  STATIONARY: {
    verticalAlignMode: 'BASELINE',
    scaleFitMode: 'FIT_CONTAIN',
    centerCalculationMode: 'BOUNDING_BOX',
    targetHeightPercent: 80,
    bottomBaselinePercent: 10,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 256,
    hardAlphaSnap: false,
    originX: 0.5,
    originY: 0.9,
  },
};

const CATEGORY_PRESETS = {
  CHARACTER: {
    verticalAlignMode: 'BASELINE',
    scaleFitMode: 'FIT_HEIGHT',
    centerCalculationMode: 'TORSO_SPINE',
    targetHeightPercent: 75,
    bottomBaselinePercent: 13,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 256,
    hardAlphaSnap: false,
    originX: 0.5,
    originY: 0.87,
  },
  PHENOMENON: PHENOMENON_PRESETS.SPHERE,
  ITEM: {
    verticalAlignMode: 'CENTER',
    scaleFitMode: 'FIT_CONTAIN',
    centerCalculationMode: 'BOUNDING_BOX',
    targetHeightPercent: 76,
    bottomBaselinePercent: 13,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 128,
    hardAlphaSnap: true,
    originX: 0.5,
    originY: 0.5,
  },
  GENERAL: {
    verticalAlignMode: 'CENTER',
    scaleFitMode: 'FIT_CONTAIN',
    centerCalculationMode: 'BOUNDING_BOX',
    targetHeightPercent: 80,
    bottomBaselinePercent: 13,
    verticalCenterPercent: 50,
    horizontalCenterPercent: 50,
    outputLogicalSize: 256,
    hardAlphaSnap: false,
    originX: 0.5,
    originY: 0.5,
  },
};

function printHelp() {
  console.log(`
Phenomenon & Sprite Sheet Preprocessor (Glyph Mania v1)

Usage:
  node preprocess-spritesheet.mjs --input <file> --name <prefix> [options]

Options:
  --help                      Show this help message and exit
  --input <path>              Source image path (single frame, strip, or grid sheet) [required]
  --output-dir <path>         Output directory (default: frontend/public/sprites/<category_dir>)
  --name <prefix>             Asset name prefix, e.g. "fire_sphere" (default: input basename)
  --category <type>           CHARACTER | PHENOMENON | ITEM | GENERAL (default: PHENOMENON)
  --shape <preset>            SPHERE | SPHERE_PROJECTILE | RING_VORTEX | LANCE_RAY | WALL | STATIONARY (for PHENOMENON)
  --cols <number>             Grid columns to slice (default: 1)
  --rows <number>             Grid rows to slice (default: 1)
  --limit <number>            Optional max frame count to extract from grid
  --preserve-relative-scale <bool>  Scale all frames by the largest frame bounds (for growth/activation sheets)
  --target-fill <percent>     Override preset targetHeightPercent (25-98)
  --origin-x <0..1>           Override Phaser origin X
  --origin-y <0..1>           Override Phaser origin Y
  --chroma <#hex|auto>        Chroma color hex (e.g. #FF00FF, #00FF00) or "auto" (default: auto)
  --tolerance <number>        Chroma Euclidean color distance threshold 0-240 (default: 55)
  --smoothness <number>       Edge feather band (default: 4)
  --clean-edges <number>      Border alpha erosion passes 0-6 (default: 2)
  --alpha-snap <true|false>   Snap semi-transparent edges to binary 0/255 alpha (default: preset)
  --size <64|128|256|512>     Logical pixel-art output frame size (default: preset)
  --layout <mode>             HORIZONTAL_STRIP | VERTICAL_STRIP | PACKED_GRID (default: HORIZONTAL_STRIP)
  --grid-cols <number>        Columns when layout=PACKED_GRID (default: 5)
  --export-individual <bool>  Also save individual normalized PNG frames (default: false)
`);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = 'true';
      }
    }
  }
  return args;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function colorDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function detectCornerChroma(data, w, h) {
  const corners = [
    [1, 1],
    [Math.max(0, w - 2), 1],
    [1, Math.max(0, h - 2)],
    [Math.max(0, w - 2), Math.max(0, h - 2)],
  ];
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (const [cx, cy] of corners) {
    const idx = (cy * w + cx) * 4;
    if (data[idx + 3] > 200) {
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
      count++;
    }
  }
  if (count === 0) return { r: 255, g: 0, b: 255, isTransparentSource: true };
  return {
    r: Math.round(rSum / count),
    g: Math.round(gSum / count),
    b: Math.round(bSum / count),
    isTransparentSource: false,
  };
}

function cleanChromaAndFloodFill(rgbaData, w, h, chromaRGB, tolerance, smoothness, cleanUpEdges, hardAlphaSnap) {
  const data = new Uint8Array(rgbaData);

  if (!chromaRGB.isTransparentSource) {
    const isMagenta = chromaRGB.r > 200 && chromaRGB.b > 200 && chromaRGB.g < 80;
    const isGreen = chromaRGB.g > 200 && chromaRGB.r < 80 && chromaRGB.b < 80;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const dist = colorDist(data[i], data[i + 1], data[i + 2], chromaRGB.r, chromaRGB.g, chromaRGB.b);
      if (dist <= tolerance) {
        data[i + 3] = 0;
      } else if (dist < tolerance + smoothness) {
        const alpha = (dist - tolerance) / smoothness;
        data[i + 3] = Math.round(data[i + 3] * alpha);
      }
    }

    // Perimeter Flood Fill
    const maxBorderDist = Math.max(tolerance * 1.5, tolerance + 25, 60);
    const queue = new Int32Array(w * h);
    const visited = new Uint8Array(w * h);
    let qHead = 0, qTail = 0;

    for (let x = 0; x < w; x++) {
      queue[qTail++] = x;
      visited[x] = 1;
      const bIdx = (h - 1) * w + x;
      queue[qTail++] = bIdx;
      visited[bIdx] = 1;
    }
    for (let y = 1; y < h - 1; y++) {
      const lIdx = y * w;
      queue[qTail++] = lIdx;
      visited[lIdx] = 1;
      const rIdx = y * w + (w - 1);
      queue[qTail++] = rIdx;
      visited[rIdx] = 1;
    }

    while (qHead < qTail) {
      const curr = queue[qHead++];
      const pIdx = curr * 4;
      const d = colorDist(data[pIdx], data[pIdx + 1], data[pIdx + 2], chromaRGB.r, chromaRGB.g, chromaRGB.b);
      if (data[pIdx + 3] === 0 || d <= maxBorderDist) {
        data[pIdx + 3] = 0;
        const cy = Math.floor(curr / w);
        const cx = curr % w;
        if (cy > 0 && !visited[(cy - 1) * w + cx]) { visited[(cy - 1) * w + cx] = 1; queue[qTail++] = (cy - 1) * w + cx; }
        if (cy < h - 1 && !visited[(cy + 1) * w + cx]) { visited[(cy + 1) * w + cx] = 1; queue[qTail++] = (cy + 1) * w + cx; }
        if (cx > 0 && !visited[cy * w + (cx - 1)]) { visited[cy * w + (cx - 1)] = 1; queue[qTail++] = cy * w + (cx - 1); }
        if (cx < w - 1 && !visited[cy * w + (cx + 1)]) { visited[cy * w + (cx + 1)] = 1; queue[qTail++] = cy * w + (cx + 1); }
      }
    }

    // Morphological Edge Erosion
    for (let pass = 0; pass < cleanUpEdges; pass++) {
      const clearIdx = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const alpha = data[idx + 3];
          if (alpha === 0) continue;
          if (alpha < 240) {
            clearIdx.push(idx);
            continue;
          }
          const hasTransNeighbor =
            (x > 0 && data[(y * w + x - 1) * 4 + 3] === 0) ||
            (x < w - 1 && data[(y * w + x + 1) * 4 + 3] === 0) ||
            (y > 0 && data[((y - 1) * w + x) * 4 + 3] === 0) ||
            (y < h - 1 && data[((y + 1) * w + x) * 4 + 3] === 0);
          if (hasTransNeighbor) {
            const dist = colorDist(data[idx], data[idx + 1], data[idx + 2], chromaRGB.r, chromaRGB.g, chromaRGB.b);
            if (dist < tolerance * 1.8) clearIdx.push(idx);
          }
        }
      }
      for (const idx of clearIdx) data[idx + 3] = 0;
    }

    // Despill border pixels
    if (cleanUpEdges > 0) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          if (data[idx + 3] === 0) continue;
          const isBorder =
            (x > 0 && data[(y * w + x - 1) * 4 + 3] === 0) ||
            (x < w - 1 && data[(y * w + x + 1) * 4 + 3] === 0) ||
            (y > 0 && data[((y - 1) * w + x) * 4 + 3] === 0) ||
            (y < h - 1 && data[((y + 1) * w + x) * 4 + 3] === 0);
          if (isBorder) {
            if (isMagenta && data[idx] > data[idx + 1] && data[idx + 2] > data[idx + 1]) {
              const spill = Math.min(data[idx], data[idx + 2]) - data[idx + 1];
              data[idx] = Math.max(0, data[idx] - spill);
              data[idx + 2] = Math.max(0, data[idx + 2] - spill);
            } else if (isGreen) {
              const avgRB = Math.round((data[idx] + data[idx + 2]) / 2);
              if (data[idx + 1] > avgRB) data[idx + 1] = avgRB;
            }
          }
        }
      }
    }
  }

  if (hardAlphaSnap) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] >= 128) {
        data[i + 3] = 255;
      } else {
        data[i] = 0;
        data[i + 1] = 0;
        data[i + 2] = 0;
        data[i + 3] = 0;
      }
    }
  }

  return data;
}

function getBounds(data, w, h, centerMode) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  let sumX = 0, sumY = 0, sumWX = 0, sumWY = 0, sumW = 0, count = 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a >= 25) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sumX += x;
        sumY += y;
        sumWX += x * a;
        sumWY += y * a;
        sumW += a;
        count++;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  let centerX = Math.round((minX + maxX) / 2);
  let centerY = Math.round((minY + maxY) / 2);

  if (centerMode === 'CENTER_OF_MASS' && sumW > 0) {
    centerX = Math.round(sumWX / sumW);
    centerY = Math.round(sumWY / sumW);
  } else if (centerMode === 'TORSO_SPINE' && count > 0) {
    const ch = maxY - minY + 1;
    const t0 = minY + Math.round(ch * 0.2);
    const t1 = minY + Math.round(ch * 0.7);
    let tSum = 0, tCnt = 0;
    for (let y = t0; y <= t1; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (data[(y * w + x) * 4 + 3] >= 25) {
          tSum += x;
          tCnt++;
        }
      }
    }
    centerX = tCnt >= 8 ? Math.round(tSum / tCnt) : Math.round(sumX / count);
  }

  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    centerX,
    centerY,
  };
}

function getRawFrameContentBounds(rgbaData, w, h, alphaThreshold = 20) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = rgbaData[(y * w + x) * 4 + 3];
      if (a >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    padTop: minY,
    padBottom: h - 1 - maxY,
    padLeft: minX,
    padRight: w - 1 - maxX,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || Object.keys(args).length === 0) {
    printHelp();
    process.exit(0);
  }

  if (!args.input) {
    console.error('Error: --input <path> is required. Run with --help for usage.');
    process.exit(1);
  }

  const inputPath = path.resolve(args.input);
  if (!fs.existsSync(inputPath)) {
    console.error(`Error: Input file not found: ${inputPath}`);
    process.exit(1);
  }

  const category = (args.category || 'PHENOMENON').toUpperCase();
  const shape = args.shape ? args.shape.toUpperCase() : (category === 'PHENOMENON' ? 'SPHERE' : undefined);
  const rawPreset =
    category === 'PHENOMENON' && shape && PHENOMENON_PRESETS[shape]
      ? PHENOMENON_PRESETS[shape]
      : CATEGORY_PRESETS[category] || CATEGORY_PRESETS.GENERAL;

  const basePreset = {
    ...rawPreset,
    ...(args['target-fill'] !== undefined ? { targetHeightPercent: parseFloat(args['target-fill']) } : {}),
    ...(args['origin-x'] !== undefined ? { originX: parseFloat(args['origin-x']) } : {}),
    ...(args['origin-y'] !== undefined ? { originY: parseFloat(args['origin-y']) } : {}),
  };

  const preserveRelativeScale = args['preserve-relative-scale'] === 'true';
  const assetName = args.name || path.basename(inputPath, path.extname(inputPath)).replace(/\s+/g, '_').toLowerCase();
  const cols = Math.max(1, parseInt(args.cols || '1', 10));
  const rows = Math.max(1, parseInt(args.rows || '1', 10));
  const maxLimit = args.limit ? parseInt(args.limit, 10) : cols * rows;
  const totalSlices = Math.min(maxLimit, cols * rows);

  const tolerance = parseInt(args.tolerance || '55', 10);
  const smoothness = parseInt(args.smoothness || '4', 10);
  const cleanEdges = parseInt(args['clean-edges'] || '2', 10);
  const hardAlphaSnap = args['alpha-snap'] !== undefined ? args['alpha-snap'] === 'true' : basePreset.hardAlphaSnap;
  const frameSize = parseInt(args.size || String(basePreset.outputLogicalSize), 10);
  const layout = (args.layout || 'HORIZONTAL_STRIP').toUpperCase();
  const gridCols = Math.max(1, parseInt(args['grid-cols'] || '5', 10));
  const exportIndividual = args['export-individual'] === 'true';

  const defaultOutSubdir =
    category === 'PHENOMENON'
      ? path.join('frontend', 'public', 'sprites', 'phenomena')
      : category === 'ITEM'
      ? path.join('frontend', 'public', 'sprites', 'items')
      : category === 'CHARACTER'
      ? path.join('frontend', 'public', 'sprites', 'characters', 'alex')
      : path.join('frontend', 'public', 'sprites');
  const outputDir = path.resolve(args['output-dir'] || path.join(repoRoot, defaultOutSubdir));
  fs.mkdirSync(outputDir, { recursive: true });

  const meta = await sharp(inputPath).metadata();
  const cellW = Math.floor(meta.width / cols);
  const cellH = Math.floor(meta.height / rows);

  // Pass 1: extract & chroma-clean every cell so --preserve-relative-scale can compute global max bounds
  const intermediateSlices = [];
  for (let i = 0; i < totalSlices; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const { data: cellRaw, info } = await sharp(inputPath)
      .extract({ left: c * cellW, top: r * cellH, width: cellW, height: cellH })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const chromaSpec =
      !args.chroma || args.chroma.toLowerCase() === 'auto'
        ? detectCornerChroma(cellRaw, info.width, info.height)
        : { ...hexToRgb(args.chroma), isTransparentSource: false };

    const cleanedData = cleanChromaAndFloodFill(
      cellRaw,
      info.width,
      info.height,
      chromaSpec,
      tolerance,
      smoothness,
      cleanEdges,
      hardAlphaSnap
    );

    const bounds = getBounds(cleanedData, info.width, info.height, basePreset.centerCalculationMode);
    intermediateSlices.push({ cleanedData, width: info.width, height: info.height, bounds });
  }

  const validBounds = intermediateSlices.map((s) => s.bounds).filter(Boolean);
  const maxBoundsWidth = validBounds.length > 0 ? Math.max(...validBounds.map((b) => b.width)) : 1;
  const maxBoundsHeight = validBounds.length > 0 ? Math.max(...validBounds.map((b) => b.height)) : 1;

  const normalizedLogicalFrames = [];
  const analyzedFrames = [];
  const targetMaster = 1024;

  for (let i = 0; i < intermediateSlices.length; i++) {
    const { cleanedData, width: infoWidth, height: infoHeight, bounds } = intermediateSlices[i];

    let logicalBuffer;
    let frameBounds = null;
    if (!bounds) {
      logicalBuffer = await sharp({
        create: { width: frameSize, height: frameSize, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      })
        .png()
        .toBuffer();
    } else {
      const desiredSize = (targetMaster * basePreset.targetHeightPercent) / 100;
      const refW = preserveRelativeScale ? maxBoundsWidth : bounds.width;
      const refH = preserveRelativeScale ? maxBoundsHeight : bounds.height;
      let scale;
      if (basePreset.scaleFitMode === 'FIT_WIDTH') {
        scale = desiredSize / Math.max(1, refW);
      } else if (basePreset.scaleFitMode === 'FIT_CONTAIN') {
        scale = desiredSize / Math.max(1, refH, refW);
      } else if (basePreset.scaleFitMode === 'NONE_1TO1') {
        scale = 1;
      } else {
        scale = desiredSize / Math.max(1, refH);
      }

      const scaledW = Math.max(1, Math.round(bounds.width * scale));
      const scaledH = Math.max(1, Math.round(bounds.height * scale));

      const targetCX = targetMaster * (basePreset.horizontalCenterPercent / 100);
      const destX = Math.round(targetCX - (bounds.centerX - bounds.minX) * scale);

      let destY;
      if (basePreset.verticalAlignMode === 'CENTER') {
        const targetCY = targetMaster * (basePreset.verticalCenterPercent / 100);
        destY = Math.round(targetCY - (bounds.centerY - bounds.minY) * scale);
      } else {
        const baselineY = targetMaster * (1 - basePreset.bottomBaselinePercent / 100);
        destY = Math.round(baselineY - scaledH);
      }

      const croppedBuf = await sharp(cleanedData, {
        raw: { width: infoWidth, height: infoHeight, channels: 4 },
      })
        .extract({ left: bounds.minX, top: bounds.minY, width: bounds.width, height: bounds.height })
        .resize(scaledW, scaledH, { kernel: 'nearest' })
        .png()
        .toBuffer();

      // Clip visible overlap region if offset overflows 1024 master canvas edges
      const clipLeft = Math.max(0, -destX);
      const clipTop = Math.max(0, -destY);
      const compLeft = Math.max(0, destX);
      const compTop = Math.max(0, destY);
      const visW = Math.min(scaledW - clipLeft, targetMaster - compLeft);
      const visH = Math.min(scaledH - clipTop, targetMaster - compTop);

      const clippedBuf =
        visW > 0 && visH > 0 && (clipLeft > 0 || clipTop > 0 || visW < scaledW || visH < scaledH)
          ? await sharp(croppedBuf)
              .extract({ left: clipLeft, top: clipTop, width: visW, height: visH })
              .png()
              .toBuffer()
          : croppedBuf;

      // Step A: Composite onto 1024 master canvas first (as a complete render step)
      const masterImg = sharp({
        create: { width: targetMaster, height: targetMaster, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
      });
      if (visW > 0 && visH > 0) {
        masterImg.composite([{ input: clippedBuf, left: compLeft, top: compTop }]);
      }
      const masterComposed = await masterImg.png().toBuffer();

      // Step B: Downscale in a second sharp pipeline so resize happens AFTER composite
      const { data: downRaw, info: downInfo } = await sharp(masterComposed)
        .resize(frameSize, frameSize, { kernel: 'nearest' })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      frameBounds = getRawFrameContentBounds(downRaw, downInfo.width, downInfo.height, 20);
      logicalBuffer = await sharp(downRaw, {
        raw: { width: downInfo.width, height: downInfo.height, channels: 4 },
      })
        .png()
        .toBuffer();
    }

    const frameName = `${assetName}_${String(i + 1).padStart(2, '0')}`;
    normalizedLogicalFrames.push({ name: frameName, buffer: logicalBuffer, contentBounds: frameBounds });

    if (exportIndividual) {
      const indPath = path.join(outputDir, `${frameName}.png`);
      fs.writeFileSync(indPath, logicalBuffer);
    }
  }

  let outCols = normalizedLogicalFrames.length;
  let outRows = 1;
  if (layout === 'VERTICAL_STRIP') {
    outCols = 1;
    outRows = normalizedLogicalFrames.length;
  } else if (layout === 'PACKED_GRID') {
    outCols = Math.max(1, Math.min(gridCols, normalizedLogicalFrames.length));
    outRows = Math.ceil(normalizedLogicalFrames.length / outCols);
  }

  const composites = normalizedLogicalFrames.map((item, idx) => {
    const col = layout === 'VERTICAL_STRIP' ? 0 : idx % outCols;
    const row = layout === 'VERTICAL_STRIP' ? idx : Math.floor(idx / outCols);
    const b = item.contentBounds;
    analyzedFrames.push({
      index: idx,
      name: item.name,
      x: col * frameSize,
      y: row * frameSize,
      col,
      row,
      width: frameSize,
      height: frameSize,
      contentBounds: b ? { x: b.x, y: b.y, width: b.width, height: b.height } : null,
      padding: {
        top: b ? b.padTop : 0,
        bottom: b ? b.padBottom : 0,
        left: b ? b.padLeft : 0,
        right: b ? b.padRight : 0,
      },
    });
    return { input: item.buffer, left: col * frameSize, top: row * frameSize };
  });

  const sheetPngPath = path.join(outputDir, `${assetName}_spritesheet.png`);
  const configJsonPath = path.join(outputDir, `${assetName}_spritesheet_config.json`);

  await sharp({
    create: {
      width: outCols * frameSize,
      height: outRows * frameSize,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(composites)
    .png()
    .toFile(sheetPngPath);

  const firstFrame = analyzedFrames[0];
  const contentW = firstFrame?.contentBounds?.width ?? Math.round(frameSize * 0.65);
  const charHeight = firstFrame?.contentBounds?.height ?? Math.round(frameSize * 0.75);
  const bottomMargin = firstFrame?.padding?.bottom ?? Math.round(frameSize * 0.12);
  const topHeadroom = firstFrame?.padding?.top ?? Math.round(frameSize * 0.13);
  const baselineY = frameSize - bottomMargin;

  let hitboxRecommendation;
  if (category === 'PHENOMENON' && (shape === 'SPHERE' || shape === 'SPHERE_PROJECTILE')) {
    const circleRadius = Math.round(Math.max(contentW, charHeight) * 0.42);
    const offsetX = Math.round(frameSize / 2 - circleRadius);
    const offsetY = Math.round(frameSize / 2 - circleRadius);
    hitboxRecommendation = {
      type: 'CIRCLE',
      circleRadius,
      offsetX,
      offsetY,
      phaserSnippet: `this.sprite.setOrigin(${basePreset.originX}, ${basePreset.originY}); this.sprite.body.setCircle(${circleRadius}, ${offsetX}, ${offsetY});`,
    };
  } else if (category === 'PHENOMENON' && shape === 'RING_VORTEX') {
    const hitboxW = Math.max(24, contentW);
    const hitboxH = Math.max(32, charHeight);
    const offsetX = firstFrame?.contentBounds?.x ?? Math.round((frameSize - hitboxW) / 2);
    const offsetY = firstFrame?.contentBounds?.y ?? Math.round((frameSize - hitboxH) / 2);
    hitboxRecommendation = {
      type: 'TUBE_BOX',
      hitboxWidth: hitboxW,
      hitboxHeight: hitboxH,
      offsetX,
      offsetY,
      phaserSnippet: `this.sprite.setOrigin(${basePreset.originX}, ${basePreset.originY}); this.sprite.body.setSize(${hitboxW}, ${hitboxH}); this.sprite.body.setOffset(${offsetX}, ${offsetY});`,
    };
  } else if (category === 'PHENOMENON' && shape === 'LANCE_RAY') {
    const hitboxW = contentW;
    const hitboxH = Math.max(16, Math.round(charHeight * 0.7));
    const offsetX = firstFrame?.contentBounds?.x ?? Math.round((frameSize - hitboxW) / 2);
    const offsetY = Math.round((frameSize - hitboxH) / 2);
    hitboxRecommendation = {
      type: 'DIRECTIONAL_BEAM_BOX',
      hitboxWidth: hitboxW,
      hitboxHeight: hitboxH,
      offsetX,
      offsetY,
      phaserSnippet: `this.sprite.setOrigin(${basePreset.originX}, ${basePreset.originY}); this.sprite.body.setSize(${hitboxW}, ${hitboxH}); this.sprite.body.setOffset(${offsetX}, ${offsetY});`,
    };
  } else if (category === 'ITEM' || category === 'GENERAL' || (category === 'PHENOMENON' && (shape === 'WALL' || shape === 'STATIONARY'))) {
    const hitboxW = contentW;
    const hitboxH = charHeight;
    const offsetX = firstFrame?.contentBounds?.x ?? Math.round((frameSize - hitboxW) / 2);
    const offsetY = firstFrame?.contentBounds?.y ?? Math.round((frameSize - hitboxH) / 2);
    hitboxRecommendation = {
      type: 'CENTERED_BOX',
      hitboxWidth: hitboxW,
      hitboxHeight: hitboxH,
      offsetX,
      offsetY,
      phaserSnippet: `this.sprite.setOrigin(${basePreset.originX}, ${basePreset.originY}); this.sprite.body.setSize(${hitboxW}, ${hitboxH}); this.sprite.body.setOffset(${offsetX}, ${offsetY});`,
    };
  } else {
    const suggestedHitboxW = Math.min(80, Math.round(frameSize * 0.35));
    const suggestedHitboxH = charHeight;
    const suggestedOffsetW = Math.round((frameSize - suggestedHitboxW) / 2);
    const suggestedOffsetH = Math.max(0, frameSize - suggestedHitboxH - bottomMargin);
    hitboxRecommendation = {
      hitboxWidth: suggestedHitboxW,
      hitboxHeight: suggestedHitboxH,
      offsetX: suggestedOffsetW,
      offsetY: suggestedOffsetH,
      phaserSnippet: `this.player.body.setSize(${suggestedHitboxW}, ${suggestedHitboxH}); this.player.body.setOffset(${suggestedOffsetW}, ${suggestedOffsetH});`,
    };
  }

  const canonicalShape = shape === 'SPHERE_PROJECTILE' ? 'SPHERE' : shape;
  const relPublicPath = '/' + path.relative(path.join(repoRoot, 'frontend', 'public'), sheetPngPath).replace(/\\/g, '/');
  const phaserConfig = {
    texture: assetName,
    assetCategory: category,
    ...(canonicalShape ? { phenomenonShape: canonicalShape } : {}),
    layout,
    cols: outCols,
    rows: outRows,
    frameWidth: frameSize,
    frameHeight: frameSize,
    totalFrames: normalizedLogicalFrames.length,
    origin: { x: basePreset.originX, y: basePreset.originY },
    phaserLoadCode: `this.load.spritesheet('${assetName}', '${relPublicPath}', { frameWidth: ${frameSize}, frameHeight: ${frameSize}, margin: 0, spacing: 0 });`,
    padding: {
      unit: 'game pixels',
      frameSize,
      targetCharacterHeight: charHeight,
      bottomGroundMargin: bottomMargin,
      jumpHeadroom: topHeadroom,
      groundBaselineY: baselineY,
      horizontalCenterPercent: basePreset.horizontalCenterPercent ?? 50,
      topPadding: topHeadroom,
      bottomPadding: bottomMargin,
      leftPadding: firstFrame?.padding?.left ?? 0,
      rightPadding: firstFrame?.padding?.right ?? 0,
      hitboxRecommendation,
    },
    frames: analyzedFrames,
  };

  fs.writeFileSync(configJsonPath, JSON.stringify(phaserConfig, null, 2));

  console.log(`Processed ${normalizedLogicalFrames.length} frames (${category}${shape ? ' / ' + shape : ''})`);
  console.log(`-> Spritesheet PNG: ${sheetPngPath}`);
  console.log(`-> Phaser Config JSON: ${configJsonPath}`);
}

main().catch((err) => {
  console.error('Preprocessing failed:', err);
  process.exit(1);
});
