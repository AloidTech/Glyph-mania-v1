/**
 * generate-sprite-manifest.ts
 *
 * Scans `frontend/public/sprites/**` for sprite images and companion
 * `*_config.json` metadata, writing `frontend/public/sprites/manifest.json`.
 *
 * Designed to be fault-tolerant (skips half-written files or invalid JSON)
 * and supports `--watch` for debounced manual file tracking.
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';

export type SpriteManifestDomain = 'PHENOMENON' | 'CHARACTER' | 'ITEM' | 'GENERAL';

export interface SpriteManifestEntry {
  id: string;
  name: string;
  domain: SpriteManifestDomain;
  isAnchor: boolean;
  publicUrl: string;
  configUrl?: string;
  rawSourceUrl?: string;
  width: number;
  height: number;
  cols: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  totalFrames: number;
  assetCategory?: string;
  phenomenonShape?: string;
  layout?: string;
  origin?: { x: number; y: number };
  modifiedAt: string;
  fileSizeBytes: number;
}

export interface SpriteManifestDocument {
  version: number;
  generatedAt: string;
  totalAssets: number;
  entries: SpriteManifestEntry[];
}

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

function getSpritesRoot(customRoot?: string): string {
  if (customRoot) return path.resolve(customRoot);
  return path.resolve(import.meta.dirname, '../public/sprites');
}

function walkFilesRecursive(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;

  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return results;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFilesRecursive(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function classifyDomain(relPosix: string): { domain: SpriteManifestDomain; isAnchor: boolean } {
  const lower = relPosix.toLowerCase();
  const isAnchor = lower.includes('/anchors/') || lower.startsWith('anchors/') || lower.includes('_raw_grid') || lower.includes('_anchor');

  if (lower.startsWith('phenomena/')) {
    return { domain: 'PHENOMENON', isAnchor };
  }
  if (lower.startsWith('characters/')) {
    return { domain: 'CHARACTER', isAnchor };
  }
  if (lower.startsWith('items/')) {
    return { domain: 'ITEM', isAnchor };
  }
  return { domain: 'GENERAL', isAnchor };
}

function inferGridFromDimensions(width: number, height: number): {
  cols: number;
  rows: number;
  frameWidth: number;
  frameHeight: number;
  totalFrames: number;
} {
  if (width <= 0 || height <= 0) {
    return { cols: 1, rows: 1, frameWidth: 0, frameHeight: 0, totalFrames: 1 };
  }
  if (width >= height * 1.6 && width % height === 0) {
    const cols = Math.max(1, Math.round(width / height));
    return { cols, rows: 1, frameWidth: height, frameHeight: height, totalFrames: cols };
  }
  if (height >= width * 1.6 && height % width === 0) {
    const rows = Math.max(1, Math.round(height / width));
    return { cols: 1, rows, frameWidth: width, frameHeight: width, totalFrames: rows };
  }
  return { cols: 1, rows: 1, frameWidth: width, frameHeight: height, totalFrames: 1 };
}

function findCompanionConfigPath(imagePath: string): string | null {
  const dir = path.dirname(imagePath);
  const ext = path.extname(imagePath);
  const base = path.basename(imagePath, ext);

  const candidates = [
    path.join(dir, `${base}_config.json`),
    path.join(dir, `${base.replace(/_spritesheet$/i, '')}_spritesheet_config.json`),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function findMatchingAnchorUrl(
  spritesRoot: string,
  relPosix: string,
  baseName: string,
  allImagePosixSet: Set<string>
): string | undefined {
  const cleanPrefix = baseName.replace(/_spritesheet$/i, '');
  const parts = relPosix.split('/');
  const domainFolder = parts.length > 1 ? parts[0] : '';

  const candidateSubpaths = [
    ...(parts.length >= 3 && domainFolder === 'characters'
      ? [
          `${parts[0]}/${parts[1]}/anchors/${cleanPrefix}_raw_grid.png`,
          `${parts[0]}/${parts[1]}/anchors/${cleanPrefix}_anchor.png`,
        ]
      : []),
    ...(domainFolder
      ? [
          `${domainFolder}/anchors/${cleanPrefix}_raw_grid.png`,
          `${domainFolder}/anchors/${cleanPrefix}_anchor.png`,
          `${domainFolder}/anchors/${cleanPrefix.replace(/_(projectile|stationary|activation)$/i, '')}_raw_grid.png`,
          `${domainFolder}/anchors/${cleanPrefix.replace(/_(projectile|stationary|activation)$/i, '')}_anchor.png`,
        ]
      : []),
  ];

  for (const cand of candidateSubpaths) {
    if (allImagePosixSet.has(cand) && fs.existsSync(path.join(spritesRoot, cand))) {
      return `/sprites/${cand}`;
    }
  }
  return undefined;
}

export async function generateSpriteManifest(customRoot?: string): Promise<SpriteManifestDocument> {
  const spritesRoot = getSpritesRoot(customRoot);
  fs.mkdirSync(spritesRoot, { recursive: true });
  const manifestPath = path.join(spritesRoot, 'manifest.json');

  const allFiles = walkFilesRecursive(spritesRoot);
  const imageFiles = allFiles.filter((filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    return IMAGE_EXTENSIONS.has(ext);
  });

  const allImagePosixSet = new Set(
    imageFiles.map((f) => path.relative(spritesRoot, f).replace(/\\/g, '/'))
  );

  const entries: SpriteManifestEntry[] = [];

  for (const filePath of imageFiles.sort()) {
    try {
      const stat = fs.statSync(filePath);
      if (stat.size === 0) continue;

      const meta = await sharp(filePath).metadata();
      const width = meta.width ?? 0;
      const height = meta.height ?? 0;
      if (width <= 0 || height <= 0) continue;

      const relPosix = path.relative(spritesRoot, filePath).replace(/\\/g, '/');
      const ext = path.extname(filePath);
      const baseName = path.basename(filePath, ext);
      const { domain, isAnchor } = classifyDomain(relPosix);

      const inferred = inferGridFromDimensions(width, height);
      let cols = inferred.cols;
      let rows = inferred.rows;
      let frameWidth = inferred.frameWidth;
      let frameHeight = inferred.frameHeight;
      let totalFrames = inferred.totalFrames;
      let assetCategory: string | undefined;
      let phenomenonShape: string | undefined;
      let layout: string | undefined;
      let origin: { x: number; y: number } | undefined;
      let configUrl: string | undefined;

      const configPath = findCompanionConfigPath(filePath);
      if (configPath) {
        try {
          const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
          configUrl = `/sprites/${path.relative(spritesRoot, configPath).replace(/\\/g, '/')}`;
          if (typeof parsed.cols === 'number' && parsed.cols > 0) cols = parsed.cols;
          if (typeof parsed.rows === 'number' && parsed.rows > 0) rows = parsed.rows;
          if (typeof parsed.frameWidth === 'number' && parsed.frameWidth > 0) frameWidth = parsed.frameWidth;
          if (typeof parsed.frameHeight === 'number' && parsed.frameHeight > 0) frameHeight = parsed.frameHeight;
          if (typeof parsed.totalFrames === 'number' && parsed.totalFrames > 0) totalFrames = parsed.totalFrames;
          if (typeof parsed.assetCategory === 'string') assetCategory = parsed.assetCategory;
          if (typeof parsed.phenomenonShape === 'string') phenomenonShape = parsed.phenomenonShape;
          if (typeof parsed.layout === 'string') layout = parsed.layout;
          if (parsed.origin && typeof parsed.origin.x === 'number' && typeof parsed.origin.y === 'number') {
            origin = { x: parsed.origin.x, y: parsed.origin.y };
          }
        } catch {
          // Malformed or half-written JSON config should never crash manifest generation
        }
      }

      const rawSourceUrl = isAnchor
        ? undefined
        : findMatchingAnchorUrl(spritesRoot, relPosix, baseName, allImagePosixSet);

      entries.push({
        id: relPosix,
        name: baseName.replace(/_spritesheet$/i, ''),
        domain,
        isAnchor,
        publicUrl: `/sprites/${relPosix}`,
        ...(configUrl ? { configUrl } : {}),
        ...(rawSourceUrl ? { rawSourceUrl } : {}),
        width,
        height,
        cols,
        rows,
        frameWidth,
        frameHeight,
        totalFrames,
        ...(assetCategory ? { assetCategory } : {}),
        ...(phenomenonShape ? { phenomenonShape } : {}),
        ...(layout ? { layout } : {}),
        ...(origin ? { origin } : {}),
        modifiedAt: stat.mtime.toISOString(),
        fileSizeBytes: stat.size,
      });
    } catch {
      // Skip transient / unreadable / partially written files without crashing the watcher
      continue;
    }
  }

  // Sort runtime sheets before raw anchors, then alphabetically by domain and name
  entries.sort((a, b) => {
    if (a.isAnchor !== b.isAnchor) return a.isAnchor ? 1 : -1;
    if (a.domain !== b.domain) return a.domain.localeCompare(b.domain);
    return a.name.localeCompare(b.name);
  });

  const payloadWithoutTimestamp = JSON.stringify(
    { version: 1, totalAssets: entries.length, entries },
    null,
    2
  );

  // Only rewrite manifest.json if entries/contents actually changed to avoid watcher feedback loops
  let existingBodyNormalized = '';
  if (fs.existsSync(manifestPath)) {
    try {
      const existingRaw = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      existingBodyNormalized = JSON.stringify(
        {
          version: existingRaw.version ?? 1,
          totalAssets: existingRaw.totalAssets ?? 0,
          entries: existingRaw.entries ?? [],
        },
        null,
        2
      );
    } catch {
      existingBodyNormalized = '';
    }
  }

  const doc: SpriteManifestDocument = {
    version: 1,
    generatedAt: new Date().toISOString(),
    totalAssets: entries.length,
    entries,
  };

  if (existingBodyNormalized !== payloadWithoutTimestamp) {
    fs.writeFileSync(manifestPath, JSON.stringify(doc, null, 2), 'utf-8');
  }

  return doc;
}

export function watchSpriteManifest(customRoot?: string): () => void {
  const spritesRoot = getSpritesRoot(customRoot);
  fs.mkdirSync(spritesRoot, { recursive: true });

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerRebuild = (filename?: string | null) => {
    if (filename && filename.replace(/\\/g, '/').endsWith('manifest.json')) {
      return;
    }
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      generateSpriteManifest(spritesRoot).catch((err) => {
        console.warn('[sprite-manifest] Rebuild warning:', err?.message ?? err);
      });
    }, 150);
  };

  const watcher = fs.watch(spritesRoot, { recursive: true }, (_eventType, filename) => {
    triggerRebuild(filename);
  });

  watcher.on('error', (err) => {
    console.warn('[sprite-manifest] Watcher error:', err?.message ?? err);
  });

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    watcher.close();
  };
}

// Run standalone CLI when executed directly via tsx/node
const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const watchMode = process.argv.includes('--watch');
  generateSpriteManifest()
    .then((doc) => {
      console.log(`Sprite manifest generated: ${doc.totalAssets} assets indexed in frontend/public/sprites/manifest.json`);
      if (watchMode) {
        console.log('Watching frontend/public/sprites/ for manual additions, edits, or deletions...');
        watchSpriteManifest();
      }
    })
    .catch((err) => {
      console.error('Failed to generate sprite manifest:', err);
      process.exit(1);
    });
}
