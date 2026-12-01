import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Library build: ui/vendor/editor.js (an ES module) and ui/vendor/editor.css.
// The Tauri window loads them from ui/, so the app needs no dev server for the editor.
export default defineConfig({
  plugins: [preact()],
  build: {
    outDir: '../ui/vendor',
    emptyOutDir: true,
    lib: { entry: 'src/main.jsx', formats: ['es'], fileName: () => 'editor.js', cssFileName: 'editor' },
    rollupOptions: { output: { chunkFileNames: 'chunks/[name]-[hash].js', minify: true } },
  },
  define: { 'process.env.NODE_ENV': '"production"' },
});
