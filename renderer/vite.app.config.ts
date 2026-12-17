import { defineConfig } from 'vite';

// Build da página do companion (app/) para dist-app/. Caminhos relativos: o host serve a pasta em app.tensho.
export default defineConfig({
  root: 'app',
  base: './',
  build: { outDir: '../dist-app', emptyOutDir: true, target: 'es2022' },
} as any);
