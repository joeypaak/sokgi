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
    // `wails3 dev` connects over IPv4 only, but Vite's default "localhost"
    // can mean IPv6 (::1) on macOS, which leaves the app window empty.
    host: '127.0.0.1',
    port: Number(process.env.WAILS_VITE_PORT) || 9245,
    strictPort: true,
  },
});
