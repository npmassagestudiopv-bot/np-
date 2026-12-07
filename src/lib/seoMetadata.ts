import type { SeoOptions } from './seoContext';

const pageTypes = new Set(['WebPage', 'CollectionPage', 'AboutPage', 'ContactPage', 'ItemPage']);
export const OG_IMAGE_URL = 'https://storage.helloreaddy.io/project_files/ac01bae9-5287-435a-8690-39522f5115fa/d18440ff-bd47-4b28-a3cc-8052cb5d4e2f_compressed_np-massage-studio-og-1200x630.webp';
export const OG_IMAGE_ALT = 'NP Massage Studio — масажно студио във Велико Търново и Павликени';
const defaultImage = OG_IMAGE_URL;

function shareImage(value: string | undefined, baseUrl: string, fallback: string) {
  if (!value) return fallback;
  try {
    const url = new URL(value, baseUrl);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : fallback;
  } catch {
    return fallback;
  }
}

export function normalizeSeo(options: SeoOptions, baseUrl: string): SeoOptions {
  const canonical = options.canonical ? new URL(options.canonical, baseUrl).href : undefined;
  const isEn = canonical && (/^\/en(?:\/|$)/).test(new URL(canonical).pathname);
  return {
    ...options,
    canonical,
    og: {
      ...options.og,
      url: canonical || options.og?.url,
      locale: options.og?.locale || (isEn ? 'en_US' : 'bg_BG'),
    },
    schemas: options.schemas?.map((schema) => canonical && pageTypes.has(schema.type)
      ? { ...schema, data: { ...schema.data, '@id': canonical, url: canonical, inLanguage: isEn ? 'en' : 'bg' } }
      : schema),
  };
}

export function resolveSeoHead(options: SeoOptions, baseUrl: string) {
  const { title, description, canonical, hreflangs, og, twitter, robots, noIndex, geo } = options;
  const image = shareImage(og?.image, baseUrl, defaultImage);
  const isSharedImage = image === OG_IMAGE_URL;
  const names = {
    description,
    robots: noIndex ? 'noindex, nofollow' : robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    'twitter:card': twitter?.card || 'summary_large_image',
    'twitter:title': twitter?.title || title,
    'twitter:description': twitter?.description || description,
    'twitter:image': shareImage(twitter?.image, baseUrl, image),
    ...(isSharedImage ? { 'twitter:image:alt': OG_IMAGE_ALT } : {}),
    'geo.placename': geo?.placename,
    'geo.region': geo?.region,
    'geo.position': geo?.position,
    ICBM: geo?.icbm,
  };
  const properties = {
    'og:title': og?.title || title,
    'og:description': og?.description || description,
    'og:url': og?.url,
    'og:type': og?.type || 'website',
    'og:image': image,
    ...(isSharedImage ? {
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:type': 'image/webp',
      'og:image:alt': OG_IMAGE_ALT,
    } : {}),
    'og:locale': og?.locale || 'bg_BG',
    'og:site_name': 'NP Massage Studio',
  };
  const links: Array<{ rel: string; href: string; hreflang?: string }> = [];
  if (canonical) links.push({ rel: 'canonical', href: canonical });
  for (const { lang, url } of hreflangs || []) {
    links.push({ rel: 'alternate', hreflang: lang, href: new URL(url, baseUrl).href });
  }
  return {
    title,
    meta: [
      ...Object.entries(names).map(([name, content]) => ({ name, content })),
      ...Object.entries(properties).map(([property, content]) => ({ property, content })),
      ...(og?.localeAlternate || []).map((content) => ({ property: 'og:locale:alternate', content })),
    ].filter(({ content }) => Boolean(content)),
    links,
    schemas: (options.schemas || []).map(({ type, data }) =>
      JSON.stringify({ '@context': 'https://schema.org', '@type': type, ...data }).replace(/</g, '\\u003c')),
  };
}
