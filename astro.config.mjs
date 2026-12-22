import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

export default defineConfig({
  site: process.env.SITE_URL || 'https://www.propelupagency.com',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  vite: { build: { assetsInlineLimit: 0 } },
  devToolbar: { enabled: false },
});
