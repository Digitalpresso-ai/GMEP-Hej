import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// API_PORT는 scripts/dev.mjs가 api를 띄운 포트로 넘긴다. 없으면 apps/api의 기본 포트(apps/api/src/container.ts)를 쓴다.
const apiPort = process.env.API_PORT?.trim() || '8787';
const apiOrigin = `http://localhost:${apiPort}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': apiOrigin,
    },
  },
});
