import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  resolve: {
    alias: {
      // The shared helpers used to live in their own package; keep the import path.
      '@sokgi/shared': fileURLToPath(new URL('./src/shared', import.meta.url)),
    },
  },
  server: {
    port: Number(process.env.WAILS_VITE_PORT) || 9245,
    strictPort: true,
  },
});
