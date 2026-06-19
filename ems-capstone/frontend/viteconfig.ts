import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * In development, Vite proxies /api/* to the API Gateway so the browser
 * never makes a cross-origin request — eliminating all CORS issues locally.
 *
 * In production, serve the built React app behind the same domain/reverse proxy
 * (nginx, Caddy, etc.) as the API Gateway, or set VITE_API_URL to the gateway's
 * public URL and rely on the CORS policy in main.ts.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        // Vite's proxy strips /api before forwarding if rewrite is set;
        // we keep /api in place because the gateway expects it.
      },
    },
  },
});
