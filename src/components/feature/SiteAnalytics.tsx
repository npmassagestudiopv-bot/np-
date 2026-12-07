import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { consentChangeEvent, consentStorageKey } from '@/lib/cookieConsent';
import { syncSiteAnalytics, trackContactClick } from '@/lib/siteAnalytics';

export default function SiteAnalytics() {
  const { pathname } = useLocation();

  useEffect(() => {
    syncSiteAnalytics();
  }, [pathname]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === consentStorageKey || event.key === null) syncSiteAnalytics();
    };
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest('a[href]');
      if (link?.getAttribute('href') === 'tel:+359988926120') trackContactClick('call_click');
      if (link?.getAttribute('data-contact-action') === 'directions') trackContactClick('directions_click');
    };
    window.addEventListener(consentChangeEvent, syncSiteAnalytics);
    window.addEventListener('storage', onStorage);
    document.addEventListener('click', onClick);
    return () => {
      window.removeEventListener(consentChangeEvent, syncSiteAnalytics);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('click', onClick);
    };
  }, []);

  return null;
}
