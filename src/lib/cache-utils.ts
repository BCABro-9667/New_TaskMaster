// Utility functions for caching data in localStorage and cookies
import { canWriteOptionalCookies, getCookieConsent } from './cookie-consent';

const CACHE_PREFIX = 'taskmaster_cache_';
const CACHE_EXPIRY = 30 * 24 * 60 * 60 * 1000; // 30 days cache expiry for instant returning visits
const CACHE_META_COOKIE = 'taskmaster_cache_meta';
const PERSISTENT_COOKIE_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // Browser-max 400 days

interface CacheItem<T> {
  data: T;
  timestamp: number;
  expiry: number;
}

function getCookieSecurityAttributes(): string {
  if (typeof window === 'undefined') return 'SameSite=Lax';
  const isHttps = window.location.protocol === 'https:';
  let isEmbedded = false;
  try {
    isEmbedded = window.self !== window.top;
  } catch {
    isEmbedded = true;
  }
  if (isHttps && isEmbedded) {
    return 'SameSite=None; Secure; Partitioned';
  }
  if (isHttps) {
    return 'SameSite=Lax; Secure';
  }
  return 'SameSite=Lax';
}

export function setAppCookie(
  name: string,
  value: string,
  maxAgeSeconds: number = PERSISTENT_COOKIE_MAX_AGE_SECONDS,
  options?: { essential?: boolean }
): void {
  if (typeof document === 'undefined') return;
  if (!options?.essential && !canWriteOptionalCookies(getCookieConsent())) {
    return;
  }
  try {
    const expires = new Date(Date.now() + maxAgeSeconds * 1000).toUTCString();
    const attrs = getCookieSecurityAttributes();
    document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; expires=${expires}; ${attrs}`;
  } catch (error) {
    console.warn('Failed to set cookie:', error);
  }
}

export function getAppCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const encodedName = `${encodeURIComponent(name)}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(encodedName)) {
        return decodeURIComponent(trimmed.substring(encodedName.length));
      }
    }
    return null;
  } catch (error) {
    console.warn('Failed to get cookie:', error);
    return null;
  }
}

export function deleteAppCookie(name: string): void {
  if (typeof document === 'undefined') return;
  try {
    const attrs = getCookieSecurityAttributes();
    document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; ${attrs}`;
  } catch (error) {
    console.warn('Failed to delete cookie:', error);
  }
}

export function setCache<T>(key: string, data: T, expiry: number = CACHE_EXPIRY): void {
  if (typeof window === 'undefined') return;

  const now = Date.now();
  const cacheItem: CacheItem<T> = {
    data,
    timestamp: now,
    expiry: now + expiry
  };

  try {
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(cacheItem));
    setAppCookie(CACHE_META_COOKIE, JSON.stringify({ lastKey: key, syncedAt: now }));
  } catch (error) {
    console.warn('Failed to set cache item:', error);
  }
}

export function getCacheTimestamp(key: string): number | undefined {
  if (typeof window === 'undefined') return undefined;

  try {
    const cached = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!cached) return undefined;

    const cacheItem: CacheItem<unknown> = JSON.parse(cached);
    if (Date.now() > cacheItem.expiry) {
      return undefined;
    }

    return cacheItem.timestamp;
  } catch {
    return undefined;
  }
}

export function getCache<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;

  try {
    const cached = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!cached) return null;

    const cacheItem: CacheItem<T> = JSON.parse(cached);

    if (Date.now() > cacheItem.expiry) {
      localStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }

    return cacheItem.data;
  } catch (error) {
    console.warn('Failed to get cache item:', error);
    return null;
  }
}

export function clearCache(key: string): void {
  if (typeof window === 'undefined') return;

  try {
    localStorage.removeItem(`${CACHE_PREFIX}${key}`);
  } catch (error) {
    console.warn('Failed to clear cache item:', error);
  }
}

export function clearAllCache(): void {
  if (typeof window === 'undefined') return;

  try {
    Object.keys(localStorage).forEach(key => {
      if (key.startsWith(CACHE_PREFIX)) {
        localStorage.removeItem(key);
      }
    });
    deleteAppCookie(CACHE_META_COOKIE);
  } catch (error) {
    console.warn('Failed to clear cache:', error);
  }
}

export const SHOW_PENDING_HEADER_SETTING_KEY = 'taskmaster_show_pending_tasks_header';
export const WORKSPACE_SETTINGS_CHANGED_EVENT = 'taskmaster:settings-changed';

export function getShowPendingTasksHeaderSetting(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lsVal = localStorage.getItem(SHOW_PENDING_HEADER_SETTING_KEY);
    if (lsVal !== null) return lsVal === 'true';
    const cookieVal = getAppCookie(SHOW_PENDING_HEADER_SETTING_KEY);
    if (cookieVal !== null) return cookieVal === 'true';
    return false;
  } catch {
    return false;
  }
}

export function setShowPendingTasksHeaderSetting(show: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const val = show ? 'true' : 'false';
    localStorage.setItem(SHOW_PENDING_HEADER_SETTING_KEY, val);
    setAppCookie(SHOW_PENDING_HEADER_SETTING_KEY, val);
    window.dispatchEvent(new Event(WORKSPACE_SETTINGS_CHANGED_EVENT));
  } catch (error) {
    console.warn('Failed to save pending tasks header setting:', error);
  }
}