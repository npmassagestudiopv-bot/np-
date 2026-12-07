export const consentStorageKey = 'np_cookie_consent';
export const consentChangeEvent = 'np-cookie-consent-change';
export const consentSettingsEvent = 'np-open-cookie-settings';

export function hasCookieConsent(category: 'analytics' | 'marketing') {
  try {
    const saved = JSON.parse(window.localStorage.getItem(consentStorageKey) ?? 'null');
    return saved?.accepted === true && saved[category] === true;
  } catch {
    return false;
  }
}
