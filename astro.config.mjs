import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// En Netlify, URL es el dominio principal del sitio: al conectar un dominio propio se actualiza solo.
export default defineConfig({
  site: process.env.URL || 'https://bioshuar.netlify.app',
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (p) => !p.includes('/login/') && !p.includes('/panel/') })],
  vite: { build: { assetsInlineLimit: 0 } },
});
