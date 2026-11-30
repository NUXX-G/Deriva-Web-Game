import { defineConfig } from 'vite';
import path from 'node:path';
import { execSync } from 'node:child_process';

// versión visible en el juego e informes: commit de git + fecha de compilación
let commit = (process.env.DERIVA_COMMIT || 'dev').slice(0, 7);
if (commit === 'dev') try { commit = execSync('git rev-parse --short HEAD', { cwd: import.meta.dirname }).toString().trim(); } catch {}
const VERSION = `${process.env.npm_package_version || '1.0.0'}+${commit}`;

export default defineConfig({
  define: { __DERIVA_VERSION__: JSON.stringify(VERSION), __DERIVA_BUILD__: JSON.stringify(new Date().toISOString()) },
  root: path.resolve(import.meta.dirname, 'client'),
  base: './',
  publicDir: false,
  server: { fs: { allow: [path.resolve(import.meta.dirname)] } },
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
});
