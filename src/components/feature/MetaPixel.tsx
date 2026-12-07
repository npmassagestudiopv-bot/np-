import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { consentChangeEvent } from '@/lib/cookieConsent';
import { trackPageView } from '@/lib/metaPixel';

export default function MetaPixel() {
  const { pathname, key } = useLocation();

  useEffect(() => {
    const track = () => trackPageView(pathname, key);
    track();
    window.addEventListener(consentChangeEvent, track);
    window.addEventListener('storage', track);
    return () => {
      window.removeEventListener(consentChangeEvent, track);
      window.removeEventListener('storage', track);
    };
  }, [pathname, key]);

  return null;
}
