import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import tailwindcss from '@tailwindcss/vite';

// The whole UI: one app built into ../ui, which the archeture binary embeds and serves.
// The Preact preset maps react and react-dom to preact/compat, so the code is written as React.
export default defineConfig({
  plugins: [preact(), tailwindcss()],
  base: './',
  resolve: { alias: { '@': '/src' } },
  build: { outDir: '../ui', emptyOutDir: true },
  // Dev mode (make dev): Vite serves the page with hot reload and forwards /api to archeture on port 7330.
  // changeOrigin sets the Host header that archeture checks.
  server: {
    port: 5173,
    strictPort: true,
    proxy: { '/api': { target: 'http://127.0.0.1:7330', changeOrigin: true } },
  },
});
