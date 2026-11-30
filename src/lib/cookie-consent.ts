export const COOKIE_CONSENT_STORAGE_KEY = 'taskmaster_cookie_consent';
export const COOKIE_CONSENT_CHANGED_EVENT = 'taskmaster:cookie-consent-changed';

export type CookieConsentStatus = 'accepted' | 'rejected';

export const OPTIONAL_COOKIE_NAMES = [
  'taskmaster_cache_meta',
  'taskmaster_show_pending_tasks_header',
  'sidebar:state',
] as const;

export function parseCookieConsent(
  raw: string | null | undefined
): CookieConsentStatus | null {
  if (raw === 'accepted' || raw === 'rejected') {
    return raw;
  }
  return null;
}

export function shouldShowCookieBanner(
  consent: CookieConsentStatus | null
): boolean {
  return consent === null;
}

export function canWriteOptionalCookies(
  consent: CookieConsentStatus | null
): boolean {
  return consent === 'accepted';
}

const CONSENT_DB_NAME = 'taskmaster_auth_db';
const CONSENT_STORE_NAME = 'session';
const CONSENT_IDB_KEY = 'cookieConsent';

function saveConsentToIndexedDb(status: CookieConsentStatus): void {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const request = window.indexedDB.open(CONSENT_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(CONSENT_STORE_NAME)) {
        db.createObjectStore(CONSENT_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      try {
        const db = request.result;
        const tx = db.transaction(CONSENT_STORE_NAME, 'readwrite');
        tx.objectStore(CONSENT_STORE_NAME).put(status, CONSENT_IDB_KEY);
      } catch {
        // Ignore IDB transaction errors
      }
    };
  } catch {
    // Ignore IDB open errors
  }
}

export async function restoreCookieConsent(): Promise<CookieConsentStatus | null> {
  const local = getCookieConsent();
  if (local) return local;
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(CONSENT_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(CONSENT_STORE_NAME)) {
          db.createObjectStore(CONSENT_STORE_NAME);
        }
      };
      request.onsuccess = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(CONSENT_STORE_NAME)) {
            resolve(null);
            return;
          }
          const tx = db.transaction(CONSENT_STORE_NAME, 'readonly');
          const getReq = tx.objectStore(CONSENT_STORE_NAME).get(CONSENT_IDB_KEY);
          getReq.onsuccess = () => {
            const parsed = parseCookieConsent(getReq.result as string | undefined);
            if (parsed) {
              try {
                localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, parsed);
              } catch {
                // Ignore storage error
              }
            }
            resolve(parsed);
          };
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function getCookieConsent(): CookieConsentStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const localVal = parseCookieConsent(
      localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY)
    );
    if (localVal) return localVal;

    const encodedName = `${encodeURIComponent(COOKIE_CONSENT_STORAGE_KEY)}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(encodedName)) {
        const cookieVal = parseCookieConsent(
          decodeURIComponent(trimmed.substring(encodedName.length))
        );
        if (cookieVal) {
          try {
            localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, cookieVal);
          } catch {
            // Ignore localStorage quota errors
          }
          return cookieVal;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function setCookieConsent(status: CookieConsentStatus): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, status);
  } catch {
    // Ignore localStorage errors
  }

  saveConsentToIndexedDb(status);

  try {
    if (status === 'accepted') {
      const maxAgeSeconds = 400 * 24 * 60 * 60;
      const expires = new Date(Date.now() + maxAgeSeconds * 1000).toUTCString();
      const isHttps = window.location.protocol === 'https:';
      const isEmbedded = window.self !== window.top;
      const securityFlags =
        isHttps && isEmbedded
          ? 'SameSite=None; Secure; Partitioned'
          : isHttps
            ? 'SameSite=Lax; Secure'
            : 'SameSite=Lax';
      document.cookie = `${encodeURIComponent(COOKIE_CONSENT_STORAGE_KEY)}=${encodeURIComponent(status)}; path=/; max-age=${maxAgeSeconds}; expires=${expires}; ${securityFlags}`;
    } else {
      const cookiesToClear = [
        COOKIE_CONSENT_STORAGE_KEY,
        ...OPTIONAL_COOKIE_NAMES,
      ];
      const isHttps = window.location.protocol === 'https:';
      const isEmbedded = window.self !== window.top;
      const securityFlags =
        isHttps && isEmbedded
          ? 'SameSite=None; Secure; Partitioned'
          : 'SameSite=Lax';
      cookiesToClear.forEach((name) => {
        document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; ${securityFlags}`;
      });
    }
  } catch {
    // Ignore cookie errors
  }

  window.dispatchEvent(new Event(COOKIE_CONSENT_CHANGED_EVENT));
}
