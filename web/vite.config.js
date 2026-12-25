import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const webRoot = fileURLToPath(new URL('.', import.meta.url));

function emitAppShellManifest() {
  return {
    name: 'littleread-app-shell-manifest',
    apply: 'build',
    closeBundle() {
      const distDir = path.join(webRoot, 'dist');
      const assetsDir = path.join(distDir, 'assets');
      const assets = [];
      if (fs.existsSync(assetsDir)) {
        for (const name of fs.readdirSync(assetsDir).sort()) {
          if (name.endsWith('.br') || name.endsWith('.gz')) continue;
          assets.push(`/assets/${name}`);
        }
      }
      const publicFiles = [
        '/site.webmanifest',
        '/favicon.svg',
        '/favicon-32x32.png',
        '/apple-touch-icon.png',
        '/logo-mark.svg',
        '/icon-192.png',
        '/icon-512.png',
        '/icon-maskable-192.png',
        '/icon-maskable-512.png',
      ].filter((p) => fs.existsSync(path.join(distDir, p.slice(1))));
      const version = crypto.createHash('sha1').update(assets.join('\n')).digest('hex').slice(0, 12);
      fs.writeFileSync(
        path.join(distDir, 'app-shell-manifest.json'),
        JSON.stringify({ version, assets, publicFiles }, null, 2)
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), emitAppShellManifest()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:4100', changeOrigin: true },
      '/media': { target: 'http://127.0.0.1:4100', changeOrigin: true },
      '/course-media': { target: 'http://127.0.0.1:4100', changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
