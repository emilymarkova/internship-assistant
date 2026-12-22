import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // GitHub Pages serves project sites from /<repo-name>/. The deploy workflow sets
  // VITE_BASE_PATH from the repository; locally it defaults to "/".
  const raw = loadEnv(mode, import.meta.dirname, 'VITE_').VITE_BASE_PATH ?? '/';
  const base = `/${raw.replace(/^\/+|\/+$/g, '')}/`.replace('//', '/');
  return { base, plugins: [react(), tailwindcss()], build: { outDir: 'dist', chunkSizeWarningLimit: 900 } };
});
