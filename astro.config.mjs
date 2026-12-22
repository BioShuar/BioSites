import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { paginas } from './src/i18n/rutas.mjs';
import ingles from './src/i18n/traducir.mjs';

const site = process.env.URL || 'https://bioshuar.netlify.app';

// En Netlify, URL es el dominio principal del sitio: al conectar un dominio propio se actualiza solo.
export default defineConfig({
  site,
  trailingSlash: 'always',
  integrations: [sitemap({ filter: (p) => !p.includes('/login/') && !p.includes('/panel/'), customPages: Object.values(paginas).map((r) => new URL(r, site).href) }), ingles()],
  vite: { build: { assetsInlineLimit: 0 } },
});
