import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const srcDir = path.join(repoRoot, 'shared', 'src');
const destDir = path.join(repoRoot, 'backend', 'supabase', 'functions', '_shared', 'generated');

const HEADER = '// AUTO-GENERATED FROM shared/src — DO NOT EDIT DIRECTLY. Run: npm run sync:shared\n\n';

function collectTsFiles(dir, relBase = '') {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath, relPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      results.push({ relPath, fullPath });
    }
  }
  return results;
}

function rewriteJsSpecifiersToTs(source) {
  return source.replace(/(from\s+['"])(\.\.?\/[^'"]+?)\.js(['"])/g, '$1$2.ts$3');
}

function removeStaleFiles(currentDestDir, expectedRelPaths, relBase = '') {
  if (!fs.existsSync(currentDestDir)) return;
  for (const entry of fs.readdirSync(currentDestDir, { withFileTypes: true })) {
    const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
    const fullPath = path.join(currentDestDir, entry.name);
    if (entry.isDirectory()) {
      removeStaleFiles(fullPath, expectedRelPaths, relPath);
      if (fs.readdirSync(fullPath).length === 0) {
        fs.rmdirSync(fullPath);
      }
    } else if (!expectedRelPaths.has(relPath)) {
      fs.unlinkSync(fullPath);
    }
  }
}

if (!fs.existsSync(srcDir)) {
  console.error(`[sync:shared] Source directory not found: ${srcDir}`);
  process.exit(1);
}

fs.mkdirSync(destDir, { recursive: true });
const files = collectTsFiles(srcDir);
const expected = new Set(files.map((f) => f.relPath));

removeStaleFiles(destDir, expected);

for (const { relPath, fullPath } of files) {
  const outPath = path.join(destDir, relPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const raw = fs.readFileSync(fullPath, 'utf8');
  const rewritten = HEADER + rewriteJsSpecifiersToTs(raw);
  fs.writeFileSync(outPath, rewritten, 'utf8');
}

console.log(`[sync:shared] Synced ${files.length} shared files to backend/supabase/functions/_shared/generated`);
