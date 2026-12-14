import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// apps/api의 로컬 서버 기본 포트(apps/api/src/container.ts)와 맞춘다.
const apiOrigin = 'http://localhost:8787';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': apiOrigin,
    },
  },
});
