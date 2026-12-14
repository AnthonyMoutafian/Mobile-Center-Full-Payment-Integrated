import { defineConfig } from 'vite';

const backend = process.env.API_TARGET ?? 'http://localhost:3000';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  server: {
    host: 'localhost',
    port: 5173,
    proxy: { '/api': { target: backend, changeOrigin: false } },
  },
  preview: { proxy: { '/api': { target: backend, changeOrigin: false } } },
});
