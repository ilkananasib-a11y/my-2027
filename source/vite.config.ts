import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
export default defineConfig({
  base: './',
  plugins: [react(), tailwind()],
  build: { modulePreload: false, chunkSizeWarningLimit: 2000, assetsInlineLimit: 0,
    rollupOptions: { output: { entryFileNames: 'app.js', chunkFileNames: '[name].js', assetFileNames: 'app[extname]', inlineDynamicImports: true } } },
});
