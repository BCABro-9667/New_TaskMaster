// Client-side utility functions for durable user authentication persistence across tabs & PWA restarts.
// It is NOT marked with 'use server';

import type { User } from '@/types';
import {
  clearAllCache,
  deleteAppCookie,
  getAppCookie,
  setAppCookie,
} from './cache-utils';
import { getServerSessionUser, refreshServerSession } from './auth';
import {
  AUTH_CACHE_NAME,
  AUTH_CACHE_REQUEST_URL,
  AUTH_EXPLICIT_LOGOUT_STORAGE_KEY,
  AUTH_STATE_CHANGED_EVENT,
  PERSISTENT_SESSION_MAX_AGE_SECONDS,
  isExplicitLogoutMarked,
  parseStoredSessionUser,
  toCompactSessionUser,
} from './session-helpers';

const SESSION_COOKIE_NAME = 'taskmaster_session';
const CURRENT_USER_STORAGE_KEY = 'currentUser';
const AUTH_DB_NAME = 'taskmaster_auth_db';
const AUTH_STORE_NAME = 'session';
const AUTH_IDB_KEY = 'currentUser';
const LOGOUT_IDB_KEY = 'explicitLogout';

let memorySessionUser: User | null = null;
let inFlightRestorePromise: Promise<User | null> | null = null;

function notifyAuthStateChanged(includeStorageEvent = false): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(AUTH_STATE_CHANGED_EVENT));
  if (includeStorageEvent) {
    window.dispatchEvent(new Event('storage'));
  }
}

function requestPersistentOriginStorage(): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      void navigator.storage.persist().catch(() => {});
    }
  } catch {
    // Ignore unsupported storage.persist calls
  }
}

function setExplicitLogoutFlag(loggedOut: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (loggedOut) {
      localStorage.setItem(AUTH_EXPLICIT_LOGOUT_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(AUTH_EXPLICIT_LOGOUT_STORAGE_KEY);
    }
  } catch {
    // Ignore localStorage quota/privacy errors
  }
}

function hasLocalExplicitLogout(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return isExplicitLogoutMarked(localStorage.getItem(AUTH_EXPLICIT_LOGOUT_STORAGE_KEY));
  } catch {
    return false;
  }
}

function writeUserToLocalStorage(user: User): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(user));
  } catch {
    // If localStorage quota is full (e.g. cached large base64 images), free non-auth caches and retry
    try {
      clearAllCache();
      localStorage.setItem(CURRENT_USER_STORAGE_KEY, JSON.stringify(user));
    } catch {
      try {
        localStorage.setItem(
          CURRENT_USER_STORAGE_KEY,
          JSON.stringify(toCompactSessionUser(user))
        );
      } catch {
        // IndexedDB + CacheStorage + session cookie still preserve the session
      }
    }
  }
}

function writeSessionCookie(user: User): void {
  setAppCookie(
    SESSION_COOKIE_NAME,
    JSON.stringify(toCompactSessionUser(user)),
    PERSISTENT_SESSION_MAX_AGE_SECONDS,
    { essential: true }
  );
}

async function saveUserToCacheStorage(user: User): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(AUTH_CACHE_NAME);
    const response = new Response(JSON.stringify(user), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
    });
    await cache.put(AUTH_CACHE_REQUEST_URL, response);
  } catch {
    // Ignore CacheStorage errors in restricted/private contexts
  }
}

async function loadUserFromCacheStorage(): Promise<User | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await window.caches.open(AUTH_CACHE_NAME);
    const match = await cache.match(AUTH_CACHE_REQUEST_URL);
    if (!match) return null;
    const json = (await match.json()) as unknown;
    return parseStoredSessionUser(json);
  } catch {
    return null;
  }
}

async function clearUserFromCacheStorage(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const cache = await window.caches.open(AUTH_CACHE_NAME);
    await cache.delete(AUTH_CACHE_REQUEST_URL);
  } catch {
    // Ignore CacheStorage errors
  }
}

function saveUserToIndexedDb(user: User, clearLogoutMarker = true): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(AUTH_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(AUTH_STORE_NAME)) {
          db.createObjectStore(AUTH_STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        try {
          const tx = db.transaction(AUTH_STORE_NAME, 'readwrite');
          const store = tx.objectStore(AUTH_STORE_NAME);
          store.put(user, AUTH_IDB_KEY);
          if (clearLogoutMarker) {
            store.delete(LOGOUT_IDB_KEY);
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            resolve();
          };
        } catch {
          db.close();
          resolve();
        }
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function loadIdbState(): Promise<{ user: User | null; explicitLogout: boolean }> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve({ user: null, explicitLogout: false });
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(AUTH_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(AUTH_STORE_NAME)) {
          db.createObjectStore(AUTH_STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        try {
          if (!db.objectStoreNames.contains(AUTH_STORE_NAME)) {
            db.close();
            resolve({ user: null, explicitLogout: false });
            return;
          }
          const tx = db.transaction(AUTH_STORE_NAME, 'readonly');
          const store = tx.objectStore(AUTH_STORE_NAME);
          const getUserReq = store.get(AUTH_IDB_KEY);
          const getLogoutReq = store.get(LOGOUT_IDB_KEY);

          let resolvedUser: User | null = null;
          let resolvedLogout = false;

          getUserReq.onsuccess = () => {
            resolvedUser = parseStoredSessionUser(getUserReq.result);
          };
          getLogoutReq.onsuccess = () => {
            resolvedLogout = isExplicitLogoutMarked(
              typeof getLogoutReq.result === 'string' ? getLogoutReq.result : null
            );
          };

          tx.oncomplete = () => {
            db.close();
            resolve({ user: resolvedUser, explicitLogout: resolvedLogout });
          };
          tx.onerror = () => {
            db.close();
            resolve({ user: null, explicitLogout: false });
          };
          tx.onabort = () => {
            db.close();
            resolve({ user: null, explicitLogout: false });
          };
        } catch {
          db.close();
          resolve({ user: null, explicitLogout: false });
        }
      };
      request.onerror = () => resolve({ user: null, explicitLogout: false });
    } catch {
      resolve({ user: null, explicitLogout: false });
    }
  });
}

function clearUserFromIndexedDb(): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(AUTH_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(AUTH_STORE_NAME)) {
          db.createObjectStore(AUTH_STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        try {
          if (!db.objectStoreNames.contains(AUTH_STORE_NAME)) {
            db.close();
            resolve();
            return;
          }
          const tx = db.transaction(AUTH_STORE_NAME, 'readwrite');
          const store = tx.objectStore(AUTH_STORE_NAME);
          store.delete(AUTH_IDB_KEY);
          store.put('1', LOGOUT_IDB_KEY);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            resolve();
          };
        } catch {
          db.close();
          resolve();
        }
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function hydrateClientStores(user: User, emitEvents = false): void {
  memorySessionUser = user;
  setExplicitLogoutFlag(false);
  writeUserToLocalStorage(user);
  writeSessionCookie(user);
  void saveUserToIndexedDb(user, true);
  void saveUserToCacheStorage(user);
  requestPersistentOriginStorage();
  if (emitEvents) {
    notifyAuthStateChanged(true);
  }
}

export function getCurrentUser(): User | null {
  if (typeof window === 'undefined') return null;
  if (hasLocalExplicitLogout()) {
    memorySessionUser = null;
    return null;
  }

  if (memorySessionUser && memorySessionUser.id) {
    return memorySessionUser;
  }

  const storedUser = localStorage.getItem(CURRENT_USER_STORAGE_KEY);
  if (storedUser) {
    const parsed = parseStoredSessionUser(storedUser);
    if (parsed) {
      memorySessionUser = parsed;
      return parsed;
    }
    localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
  }

  const cookieUser = getAppCookie(SESSION_COOKIE_NAME);
  if (cookieUser) {
    const parsed = parseStoredSessionUser(cookieUser);
    if (parsed) {
      memorySessionUser = parsed;
      writeUserToLocalStorage(parsed);
      return parsed;
    }
    deleteAppCookie(SESSION_COOKIE_NAME);
  }

  return null;
}

let lastServerRefreshAt = 0;
const SERVER_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

function scheduleBackgroundServerRefresh(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  if (now - lastServerRefreshAt < SERVER_REFRESH_INTERVAL_MS) return;
  lastServerRefreshAt = now;
  window.setTimeout(() => {
    if (hasLocalExplicitLogout()) return;
    void refreshServerSession().catch(() => {});
  }, 1500);
}

export async function restorePersistedUser(): Promise<User | null> {
  if (typeof window === 'undefined') return null;

  if (inFlightRestorePromise) {
    return inFlightRestorePromise;
  }

  inFlightRestorePromise = (async () => {
    if (hasLocalExplicitLogout()) {
      memorySessionUser = null;
      return null;
    }

    const syncUser = getCurrentUser();
    if (syncUser) {
      // Keep sliding cookie, IDB, CacheStorage, and HttpOnly server cookie fresh on revisit
      hydrateClientStores(syncUser, false);
      scheduleBackgroundServerRefresh();
      return syncUser;
    }

    const idbState = await loadIdbState();
    if (idbState.explicitLogout) {
      setExplicitLogoutFlag(true);
      memorySessionUser = null;
      return null;
    }

    if (idbState.user) {
      hydrateClientStores(idbState.user, true);
      scheduleBackgroundServerRefresh();
      return idbState.user;
    }

    const cachedUser = await loadUserFromCacheStorage();
    if (cachedUser) {
      hydrateClientStores(cachedUser, true);
      scheduleBackgroundServerRefresh();
      return cachedUser;
    }

    try {
      const serverUser = (await refreshServerSession()) || (await getServerSessionUser());
      if (serverUser && serverUser.id) {
        lastServerRefreshAt = Date.now();
        hydrateClientStores(serverUser, true);
        return serverUser;
      }
    } catch {
      // Offline or server unavailable; do not wipe client session on transient network failure
    }

    return null;
  })().finally(() => {
    inFlightRestorePromise = null;
  });

  return inFlightRestorePromise;
}

export function setCurrentUser(user: User): void {
  if (typeof window !== 'undefined') {
    hydrateClientStores(user, true);
  }
}

export async function clearCurrentUser(): Promise<void> {
  if (typeof window !== 'undefined') {
    memorySessionUser = null;
    setExplicitLogoutFlag(true);
    try {
      localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    deleteAppCookie(SESSION_COOKIE_NAME);
    clearAllCache();
    await Promise.all([clearUserFromIndexedDb(), clearUserFromCacheStorage()]);
    notifyAuthStateChanged(true);
  }
}

export { toCompactSessionUser, AUTH_STATE_CHANGED_EVENT };
