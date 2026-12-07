import { hasCookieConsent } from './cookieConsent';

const measurementId = 'G-N0BB4QEHYQ';
const disableKey = 'ga-disable-G-N0BB4QEHYQ';
const hosts = new Set(['npmassagestudio.com', 'www.npmassagestudio.com']);
const denied = {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
};

type AnalyticsWindow = Window & {
  [disableKey]?: boolean;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

let initialized = false;
let enabled = false;

export function syncSiteAnalytics() {
  if (typeof window === 'undefined' || !hosts.has(window.location.hostname)) return;
  const target = window as AnalyticsWindow;
  const isAdmin = /^\/admin(?:\/|$)/.test(window.location.pathname);
  const allowed = !isAdmin && hasCookieConsent('analytics');
  target[disableKey] = !allowed;

  if (!allowed) {
    if (enabled) target.gtag?.('consent', 'update', denied);
    enabled = false;
    return;
  }

  if (!initialized) {
    target.dataLayer ??= [];
    target.gtag ??= function () { target.dataLayer!.push(arguments); };
    target.gtag('consent', 'default', denied);
    target.gtag('consent', 'update', { ...denied, analytics_storage: 'granted' });
    target.gtag('js', new Date());
    target.gtag('config', measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    const tag = document.createElement('script');
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
    tag.async = true;
    document.head.appendChild(tag);
    initialized = true;
  } else if (!enabled) {
    target.gtag?.('consent', 'update', { ...denied, analytics_storage: 'granted' });
  }
  enabled = true;
}

function trackEvent(event: 'generate_lead' | 'call_click' | 'directions_click', fields: Record<string, string> = {}) {
  try {
    syncSiteAnalytics();
    if (enabled) {
      (window as AnalyticsWindow).gtag?.('event', event, { ...fields, send_to: measurementId });
    }
  } catch {
    // A blocked or unavailable analytics tag must not interrupt a site action.
  }
}

export function trackBookingRequest(service: string, studio: string) {
  trackEvent('generate_lead', { lead_type: 'appointment', service_id: service, studio });
}

export function trackVoucherRequest(form: 'personalized' | 'catalog') {
  trackEvent('generate_lead', { lead_type: 'voucher', voucher_form: form });
}

export function trackContactClick(event: 'call_click' | 'directions_click') {
  trackEvent(event);
}
