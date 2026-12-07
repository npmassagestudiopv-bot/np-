const fs = require('node:fs');
const path = require('node:path');
const legacyRedirects = require('../src/router/legacyRedirects.json');

const escape = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const absolute = (value, base) => new URL(value, base).href;

function seoHead(head) {
  const element = (tag, attributes) => `<${tag} ${Object.entries(attributes)
    .map(([name, value]) => `${name}="${escape(value)}"`).join(' ')}>`;
  return [
    `<title>${escape(head.title)}</title>`,
    ...head.meta.map((attributes) => element('meta', attributes)),
    ...head.links.map((attributes) => element('link', attributes)),
    ...head.schemas.map((json) => `<script type="application/ld+json" data-dynamic-seo="true">${json}</script>`),
  ].join('\n');
}

async function main() {
  const { createServer } = await import('vite');
  const root = path.resolve(__dirname, '..');
  const flag = process.argv.indexOf('--out-dir');
  const out = flag < 0 ? path.join(root, 'out') : path.resolve(process.argv[flag + 1]);
  const template = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  const sitemapPath = path.join(out, 'sitemap.xml');
  const sitemap = fs.readFileSync(sitemapPath, 'utf8');
  const entries = [...sitemap.matchAll(/<url>\s*([\s\S]*?)<\/url>/g)];
  const pageUrls = entries.map((entry) => entry[1].match(/<loc>(.*?)<\/loc>/)[1]);
  // The public sitemap lists paths with a neutral origin. The real origin for
  // rendered SEO tags comes from each page's own canonical URL.
  const normalizePath = (value) => value.replace(/\/+$/, '') || '/';
  const canonicalInfo = (seo) => {
    const href = new URL(seo.canonical, 'https://localhost').href;
    const parsed = new URL(href);
    return { origin: parsed.origin, pathname: parsed.pathname, href: `${parsed.origin}${parsed.pathname}` };
  };
  // Retain fonts, assets, verification, analytics, favicons and page-independent
  // metadata. Every route gets exactly one set of its own SEO tags.
  const cleanTemplate = template
    .replace(/<title>[\s\S]*?<\/title>/gi, '')
    .replace(/<meta\b[^>]*(?:name="(?:description|robots|last-modified|geo\.[^"]*|ICBM|twitter:[^"]*)"|property="og:[^"]*")[^>]*>/gi, '')
    .replace(/<link\b[^>]*rel="canonical"[^>]*>|<link\b(?=[^>]*rel="alternate")(?=[^>]*hreflang=)[^>]*>/gi, '')
    .replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '');
  const server = await createServer({ root, server: { middlewareMode: true }, appType: 'custom' });
  const excluded = new Set();
  const results = [];
  try {
    const { renderPage, readPublicPosts } = await server.ssrLoadModule('/scripts/render-pages.tsx');
    const { resolveSeoHead } = await server.ssrLoadModule('/src/lib/seoMetadata.ts');
    const posts = await readPublicPosts();
    const renderDocument = (html, seo, lang, origin) => cleanTemplate
      .replace(/<html lang="[^"]*"/, `<html lang="${lang}"`)
      .replace('</head>', () => `${seoHead(resolveSeoHead(seo, origin))}\n</head>`)
      .replace('<div id="root"></div>', () => `<div id="root">${html}</div>`);
    let siteOrigin = '';
    for (const url of pageUrls) {
      const pathname = new URL(url).pathname;
      const { html, seo } = await renderPage(pathname, posts);
      if (!seo.canonical || !html.includes('<h1')) throw new Error(`Invalid public page: ${pathname}`);
      const canonical = canonicalInfo(seo);
      if (!siteOrigin) siteOrigin = canonical.origin;
      if (seo.noIndex || normalizePath(canonical.pathname) !== normalizePath(pathname)) excluded.add(url);
      const lang = pathname === '/en' || pathname.startsWith('/en/') ? 'en' : 'bg';
      const document = renderDocument(html, seo, lang, canonical.origin);
      const dir = path.join(out, pathname.replace(/^\//, ''));
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'index.html'), document);
      results.push({ path: pathname, canonical: canonical.href, noIndex: Boolean(seo.noIndex), bytes: Buffer.byteLength(document) });
    }
    const { html, seo } = await renderPage('/404', posts);
    fs.writeFileSync(path.join(out, '404.html'), renderDocument(html, seo, 'bg', siteOrigin || 'https://localhost'));
    const canonicalPaths = new Set(results.filter((page) => !page.noIndex && normalizePath(page.path) === normalizePath(new URL(page.canonical).pathname)).map((page) => page.path));
    for (const [from, to] of Object.entries(legacyRedirects)) {
      if (!canonicalPaths.has(to) || results.some((page) => page.path === from)) throw new Error(`Invalid legacy redirect: ${from} → ${to}`);
      const target = escape(absolute(to, siteOrigin || 'https://localhost'));
      const dir = path.join(out, from.slice(1));
      // The document redirects even on a static host without configurable HTTP redirects.
      fs.mkdirSync(dir, { recursive: true });
      const english = to.startsWith('/en/');
      const title = english ? 'This page has moved' : 'Страницата е преместена';
      const label = english ? 'Open the current page' : 'Отвори актуалния адрес';
      fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><html lang="${english ? 'en' : 'bg'}"><head><meta charset="utf-8"><title>${title}</title><link rel="canonical" href="${target}"><meta http-equiv="refresh" content="0;url=${target}"></head><body><main><p>${title}. <a href="${target}">${label}</a>.</p></main></body></html>`);
    }
    fs.writeFileSync(sitemapPath, sitemap.replace(/<url>\s*([\s\S]*?)<\/url>/g, (entry, body) => excluded.has(body.match(/<loc>(.*?)<\/loc>/)[1]) ? '' : entry));
    fs.writeFileSync(path.join(out, 'prerender-manifest.json'), JSON.stringify(results, null, 2));
    console.log(`[SEO] Pre-rendered ${results.length} real routes; removed ${excluded.size} noindex/non-canonical URLs from the build sitemap.`);
  } finally {
    await server.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
