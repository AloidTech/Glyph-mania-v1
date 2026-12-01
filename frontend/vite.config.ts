import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { generateSpriteManifest } from './scripts/generate-sprite-manifest';

function spriteManifestPlugin(): Plugin {
  const spritesRoot = path.resolve(import.meta.dirname, 'public/sprites');
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const safeRegenerate = () => {
    generateSpriteManifest(spritesRoot).catch((err) => {
      console.warn('[sprite-manifest] Generation skipped:', err?.message ?? err);
    });
  };

  return {
    name: 'glyph-mania-sprite-manifest',
    async buildStart() {
      try {
        await generateSpriteManifest(spritesRoot);
      } catch (err: any) {
        console.warn('[sprite-manifest] buildStart warning:', err?.message ?? err);
      }
    },
    configureServer(server) {
      fs.mkdirSync(spritesRoot, { recursive: true });
      safeRegenerate();

      // Watch public/sprites for manual additions, edits, or deletions
      server.watcher.add(spritesRoot);
      const handleSpriteFsEvent = (_eventName: string, filePath: string) => {
        const normalized = filePath.replace(/\\/g, '/').toLowerCase();
        if (!normalized.includes('/public/sprites/')) return;
        if (normalized.endsWith('/manifest.json')) return;

        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          safeRegenerate();
        }, 150);
      };

      server.watcher.on('add', (filePath) => handleSpriteFsEvent('add', filePath));
      server.watcher.on('change', (filePath) => handleSpriteFsEvent('change', filePath));
      server.watcher.on('unlink', (filePath) => handleSpriteFsEvent('unlink', filePath));
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), spriteManifestPlugin()],
  resolve: {
    alias: {
      '@shared': path.resolve(import.meta.dirname, '../shared/src'),
    },
  },
  server: {
    port: 3000,
    open: true,
    fs: {
      allow: [path.resolve(import.meta.dirname, '..')],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
          tensorflow: ['@tensorflow/tfjs'],
          reactVendor: ['react', 'react-dom', 'react-router-dom'],
          uiIcons: ['@phosphor-icons/react', 'react-icons'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
});
