import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { GOOGLE_SITE_VERIFICATION, REPO_URL, SITE_URL } from './site.config';

const PAGES = ['/', '/app/', '/about/', '/privacy/'];

// Use the same Content-Security-Policy locally (npm run preview) as on Netlify.
const CSP = readFileSync(resolve(__dirname, 'netlify.toml'), 'utf8').match(/Content-Security-Policy = "([^"]+)"/)?.[1] ?? '';

const headCommon = () =>
  [
    '<meta name="color-scheme" content="dark" />',
    '<meta name="theme-color" content="#09090b" />',
    '<link rel="icon" href="/favicon.ico" sizes="32x32" />',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml" />',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
    '<link rel="manifest" href="/manifest.webmanifest" />',
    '<meta name="application-name" content="Cull" />',
    '<meta name="apple-mobile-web-app-title" content="Cull" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Cull" />',
    '<meta property="og:locale" content="en_GB" />',
    `<meta property="og:image" content="${SITE_URL}/og-image.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="Cull: free photo culling in your browser, with controller support" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:image" content="${SITE_URL}/og-image.png" />`,
    '<!-- Google Search Console verification: set GOOGLE_SITE_VERIFICATION in site.config.ts -->',
    GOOGLE_SITE_VERIFICATION
      ? `<meta name="google-site-verification" content="${GOOGLE_SITE_VERIFICATION}" />`
      : '<!-- <meta name="google-site-verification" content="PASTE_CODE_HERE" /> -->',
  ].join('\n    ');

/** Fills in shared <head> tags and the site URL, and writes sitemap, robots and the service worker. */
function site(): Plugin {
  let outDir = 'dist';
  return {
    name: 'cull-site',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    transformIndexHtml(html) {
      return html
        .replace('<!--head-common-->', headCommon())
        .replaceAll('%SITE_URL%', SITE_URL)
        .replaceAll('%REPO_URL%', REPO_URL);
    },
    closeBundle() {
      const today = new Date().toISOString().slice(0, 10);
      writeFileSync(
        join(outDir, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
          PAGES.map(
            (p) =>
              `  <url><loc>${SITE_URL}${p}</loc><lastmod>${today}</lastmod><priority>${p === '/' ? '1.0' : '0.7'}</priority></url>`,
          ).join('\n') +
          '\n</urlset>\n',
      );
      writeFileSync(join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);

      // Service worker: precache every built file so the app works offline after the first visit.
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else files.push(relative(outDir, full).replaceAll('\\', '/'));
        }
      };
      walk(outDir);
      const skip = new Set(['sw.js', 'robots.txt', 'sitemap.xml', '_headers', '_redirects']);
      const urls = files
        .filter((f) => !skip.has(f) && !f.endsWith('.map'))
        .map((f) => '/' + f.replace(/(^|\/)index\.html$/, '$1'))
        .sort();
      const template = readFileSync(resolve(__dirname, 'src/sw-template.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      for (const f of files.sort()) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 12);
      writeFileSync(
        join(outDir, 'sw.js'),
        template.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(urls, null, 2)),
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), site()],
  server: { port: 5200, strictPort: true },
  preview: { port: 5201, strictPort: true, headers: { 'Content-Security-Policy': CSP } },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app/index.html'),
        about: resolve(__dirname, 'about/index.html'),
        privacy: resolve(__dirname, 'privacy/index.html'),
      },
    },
  },
});
