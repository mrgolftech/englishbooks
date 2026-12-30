import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const webRoot = fileURLToPath(new URL('.', import.meta.url));
const PRECOMPRESS_EXT = new Set(['.js', '.mjs', '.css', '.html', '.svg', '.json']);

function emitPrecompressedAssets() {
  return {
    name: 'littleread-precompress',
    apply: 'build',
    closeBundle() {
      const distDir = path.join(webRoot, 'dist');
      const targets = [path.join(distDir, 'index.html')];
      const assetsDir = path.join(distDir, 'assets');
      if (fs.existsSync(assetsDir)) {
        for (const name of fs.readdirSync(assetsDir)) {
          if (PRECOMPRESS_EXT.has(path.extname(name).toLowerCase())) {
            targets.push(path.join(assetsDir, name));
          }
        }
      }
      for (const file of targets) {
        if (!fs.existsSync(file)) continue;
        const buf = fs.readFileSync(file);
        if (buf.length < 1024) continue;
        const br = zlib.brotliCompressSync(buf, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 },
        });
        const gz = zlib.gzipSync(buf, { level: 9 });
        if (br.length < buf.length) fs.writeFileSync(`${file}.br`, br);
        if (gz.length < buf.length) fs.writeFileSync(`${file}.gz`, gz);
      }
    },
  };
}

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
  plugins: [react(), emitAppShellManifest(), emitPrecompressedAssets()],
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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/') || id.includes('node_modules/react-router')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          return undefined;
        },
      },
    },
  },
});
