import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// The whole window: one app built into ../ui, which Tauri embeds (frontendDist).
// The preset maps react and react-dom to preact/compat, so the code is written as React.
export default defineConfig({
  plugins: [preact()],
  base: './',
  build: { outDir: '../ui', emptyOutDir: true },
});
