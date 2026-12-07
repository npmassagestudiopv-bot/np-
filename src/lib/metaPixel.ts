const PIXEL_ID = '1403739435171171';
const consentStorageKey = 'np_cookie_consent';
export const consentChangeEvent = 'np-cookie-consent-change';
export const consentSettingsEvent = 'np-open-cookie-settings';
const hostedHosts = new Set(['npmassagestudio.com', 'www.npmassagestudio.com']);

type Pixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue?: unknown[][];
  push?: Pixel;
  loaded?: boolean;
  version?: string;
};
type PixelWindow = Window & { fbq?: Pixel; _fbq?: Pixel };

let initialized = false;
let consentGranted = false;
let lastNavigation: string | null = null;
const sentLeads = new Set<string>();

function hasMarketingConsent() {
  try {
    const saved = JSON.parse(localStorage.getItem(consentStorageKey) ?? 'null');
    return saved?.accepted === true && saved?.marketing === true;
  } catch {
    return false;
  }
}

function getPixel() {
  if (typeof window === 'undefined' || !hostedHosts.has(window.location.hostname)) return;
  const target = window as PixelWindow;
  if (!hasMarketingConsent()) {
    if (consentGranted) target.fbq?.('consent', 'revoke');
    consentGranted = false;
    return;
  }

  if (!target.fbq) {
    const queue = (...args: unknown[]) => {
      if (pixel.callMethod) pixel.callMethod(...args);
      else pixel.queue!.push(args);
    };
    const pixel = queue as Pixel;
    pixel.queue = [];
    pixel.push = pixel;
    pixel.loaded = true;
    pixel.version = '2.0';
    target.fbq = target._fbq = pixel;
    const script = document.createElement('script');
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    script.async = true;
    document.head.appendChild(script);
  }
  if (!consentGranted) target.fbq('consent', 'grant');
  consentGranted = true;
  if (!initialized) {
    target.fbq('init', PIXEL_ID);
    initialized = true;
  }
  return target.fbq;
}

export function trackPageView(path: string, navigationKey: string) {
  if (path === '/admin' || path.startsWith('/admin/')) return;
  const pixel = getPixel();
  const navigation = navigationKey + ':' + path;
  if (!pixel || navigation === lastNavigation) return;
  lastNavigation = navigation;
  pixel('trackSingle', PIXEL_ID, 'PageView');
  if (['/vaucheri', '/en/vouchers', '/podari-masazh'].includes(path)) {
    pixel('trackSingle', PIXEL_ID, 'ViewContent', { content_category: 'gift_voucher' });
  }
}

export function trackVoucherLead(orderId: string, value: number) {
  if (sentLeads.has(orderId)) return;
  const pixel = getPixel();
  if (!pixel) return;
  sentLeads.add(orderId);
  pixel('trackSingle', PIXEL_ID, 'Lead', { value, currency: 'EUR', content_category: 'gift_voucher' }, { eventID: orderId });
}
