import { useLayoutEffect, useContext, useRef } from 'react';
import { SeoRenderContext, type SeoOptions } from '@/lib/seoContext';
import { normalizeSeo, resolveSeoHead } from '@/lib/seoMetadata';
export type { SeoOptions, SeoSchema } from '@/lib/seoContext';

const baseUrl = (import.meta as unknown as { env: Record<string, string> }).env.VITE_SITE_URL || 'https://npmassagestudio.com';

export { baseUrl };

export function useSeo(input: SeoOptions) {
  const options = normalizeSeo(input, baseUrl);
  const appliedKey = useRef('');
  const collect = useContext(SeoRenderContext);
  collect?.(options);

  useLayoutEffect(() => {
    const key = JSON.stringify(options);
    if (appliedKey.current === key) return;
    appliedKey.current = key;

    const head = resolveSeoHead(options, baseUrl);
    if (head.title) document.title = head.title;
    document.head.querySelectorAll([
      'meta[name="description"]', 'meta[name="robots"]', 'meta[name="last-modified"]',
      'meta[name^="geo."]', 'meta[name="ICBM"]', 'meta[name^="twitter:"]', 'meta[property^="og:"]',
      'link[rel="canonical"]', 'link[rel="alternate"][hreflang]', 'script[type="application/ld+json"]',
    ].join(',')).forEach((tag) => tag.remove());

    const fragment = document.createDocumentFragment();
    for (const [tag, entries] of [['meta', head.meta], ['link', head.links]] as const) {
      for (const attributes of entries) {
        const element = document.createElement(tag);
        for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
        fragment.appendChild(element);
      }
    }
    for (const json of head.schemas) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.dataset.dynamicSeo = 'true';
      script.textContent = json;
      fragment.appendChild(script);
    }
    document.head.appendChild(fragment);
  }, [options]);
}
