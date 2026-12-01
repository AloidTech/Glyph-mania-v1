/**
 * generate-sigil-atlas.ts
 *
 * Reads sigil covers from public/sigils/covers/*.png (falling back to
 * public/sigils/svg/*.svg when no PNG cover exists), rasterizes/resizes each to
 * a 64×64 PNG using sharp, packs them into a single Phaser-ready texture atlas
 * using free-tex-packer-core, and writes to public/sigils/atlas/.
 *
 * Usage:  npx tsx scripts/generate-sigil-atlas.ts
 * Runs automatically as part of `npm run build`.
 */

import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import { packAsync } from 'free-tex-packer-core';

const COVER_DIR = path.resolve(import.meta.dirname, '../public/sigils/covers');
const SVG_DIR = path.resolve(import.meta.dirname, '../public/sigils/svg');
const ATLAS_DIR = path.resolve(import.meta.dirname, '../public/sigils/atlas');
const FRAME_SIZE = 64;

interface PackerInput {
  path: string;
  contents: Buffer;
}

async function main() {
  // 1. Ensure output directory exists
  fs.mkdirSync(ATLAS_DIR, { recursive: true });

  // 2. Discover sigil sources (preferring PNG covers over legacy SVGs, deduplicated by base name)
  const sourceMap = new Map<string, { ext: 'png' | 'svg'; filePath: string; fileName: string }>();

  if (fs.existsSync(SVG_DIR)) {
    const svgFiles = fs.readdirSync(SVG_DIR).filter((f) => f.endsWith('.svg')).sort();
    for (const file of svgFiles) {
      const base = file.replace(/\.svg$/i, '');
      sourceMap.set(base, { ext: 'svg', filePath: path.join(SVG_DIR, file), fileName: file });
    }
  }

  if (fs.existsSync(COVER_DIR)) {
    const coverFiles = fs.readdirSync(COVER_DIR).filter((f) => f.endsWith('.png')).sort();
    for (const file of coverFiles) {
      const base = file.replace(/\.png$/i, '');
      sourceMap.set(base, { ext: 'png', filePath: path.join(COVER_DIR, file), fileName: file });
    }
  }

  const entries = Array.from(sourceMap.entries()).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) {
    console.error('❌ No sigil cover PNGs or SVG files found.');
    process.exit(1);
  }

  console.log(`📦 Found ${entries.length} sigil covers to pack:`);
  entries.forEach(([, src]) => console.log(`   • ${src.fileName} (${src.ext.toUpperCase()})`));

  // 3. Resize/rasterize each asset → 64×64 transparent PNG buffer
  const packerInputs: PackerInput[] = [];

  for (const [frameName, src] of entries) {
    const inputBuffer = fs.readFileSync(src.filePath);
    const pngBuffer = await sharp(inputBuffer)
      .resize(FRAME_SIZE, FRAME_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer();

    packerInputs.push({ path: frameName, contents: pngBuffer });
    console.log(`   ✔ Prepared ${src.fileName} → ${frameName}`);
  }

  // 4. Pack into atlas using free-tex-packer-core
  const results = await packAsync(packerInputs, {
    textureName: 'sigils-atlas',
    width: 512,
    height: 512,
    fixedSize: false,
    padding: 2,
    allowRotation: false,
    detectIdentical: true,
    allowTrim: false,
    exporter: 'Phaser3',
    packer: 'MaxRectsBin',
    packerMethod: 'BestShortSideFit',
  });

  // 5. Write output files
  for (const result of results) {
    const outPath = path.join(ATLAS_DIR, result.name);
    fs.writeFileSync(outPath, result.buffer);
    console.log(`   💾 Wrote ${outPath} (${result.buffer.length} bytes)`);
  }

  // 6. Verify frame count in JSON (handles both Phaser 3 array format and Hash format)
  const jsonFile = results.find((r) => r.name.endsWith('.json'));
  if (jsonFile) {
    const atlas = JSON.parse(jsonFile.buffer.toString());
    const frameCount = atlas.textures?.[0]?.frames?.length ?? Object.keys(atlas.frames || {}).length;
    console.log(`\n✅ Atlas generated: ${frameCount} frames packed successfully.`);
  }
}

main().catch((err) => {
  console.error('❌ Atlas generation failed:', err);
  process.exit(1);
});
