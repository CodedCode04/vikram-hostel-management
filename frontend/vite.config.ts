import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: { port: 3000, proxy: { '/api': { target: 'http://localhost:5000', changeOrigin: false } } },
  build: { outDir: 'build' },
  test: { environment: 'jsdom', globals: true },
});
