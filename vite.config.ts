import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Plain Vite + React. No extra plugins: keep the toolchain small and free.
export default defineConfig(({ mode }) => {
  // The public address of the app (for example https://snacktic.com), set as VITE_SITE_URL in Cloudflare Pages. Link previews
  // (WhatsApp and others) need a full address for the preview picture.
  const siteUrl = (loadEnv(mode, '.', 'VITE_').VITE_SITE_URL ?? '').replace(/\/$/, '');
  return {
  plugins: [
    react(),
    { name: 'site-url', transformIndexHtml: (html: string) => html.split('__SITE_URL__').join(siteUrl) },
  ],
  // The build date, sent with bug reports so we know which version a problem came from.
  define: { __APP_BUILD__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  };
});
