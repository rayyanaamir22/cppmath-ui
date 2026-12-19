import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'web',
  base: './', // GitHub Pages serves the site under /cppmath-ui/
  worker: { format: 'es' }, // the Emscripten module is an ES module
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
});
