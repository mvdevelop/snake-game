/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The project is "type": "module", so `__dirname` is unavailable —
// derive it from the module URL instead.
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@core': path.resolve(__dirname, 'src/core'),
      '@ui': path.resolve(__dirname, 'src/ui'),
      '@games': path.resolve(__dirname, 'src/games'),
      '@routes': path.resolve(__dirname, 'src/routes'),
    },
  },
  build: {
    // Code-splitting por jogo: cada chunk fica menor que o budget
    chunkSizeWarningLimit: 120,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-router')) return 'router-vendor';
            if (id.includes('zustand')) return 'state-vendor';
            if (id.includes('localforage')) return 'storage-vendor';
            if (id.includes('react')) return 'react-vendor';
            return 'vendor';
          }
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}', 'src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.{ts,tsx}', 'src/games/**/*.{ts,tsx}'],
      reporter: ['text', 'html'],
    },
  },
});
