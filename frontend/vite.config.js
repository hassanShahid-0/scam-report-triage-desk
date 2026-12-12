import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// In development, /api is proxied to the NestJS backend so no CORS setup is needed.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target: env.VITE_PROXY_TARGET || 'http://localhost:3000', changeOrigin: true },
      },
    },
    css: {
      preprocessorOptions: {
        // Bootstrap 5.3 still uses @import and global functions; silence Dart Sass deprecation noise.
        scss: { quietDeps: true, silenceDeprecations: ['import', 'global-builtin', 'color-functions', 'if-function'] },
      },
    },
    build: { chunkSizeWarningLimit: 900 },
  };
});
