import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({ mode }) => {
  if (process.env.VERCEL === '1') {
    const env = loadEnv(mode, process.cwd());
    for (const name of ['VITE_API_ORIGIN', 'VITE_FIREBASE_CONFIG']) {
      if (!env[name]) throw new Error(`${name} is required on Vercel.`);
    }
    const origin = new URL(env.VITE_API_ORIGIN);
    if (origin.protocol !== 'https:' || origin.origin !== env.VITE_API_ORIGIN) {
      throw new Error('VITE_API_ORIGIN must be a bare HTTPS origin.');
    }
    const firebase = JSON.parse(env.VITE_FIREBASE_CONFIG);
    if (!firebase.projectId || !firebase.authDomain || !firebase.apiKey) {
      throw new Error('VITE_FIREBASE_CONFIG requires projectId, authDomain, and apiKey.');
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
