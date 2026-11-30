// Client-side utility functions for durable user authentication persistence across tabs & PWA restarts.
// It is NOT marked with 'use server';

import type { User } from '@/types';
import {
  clearAllCache,
  deleteAppCookie,
  getAppCookie,
  setAppCookie,
} from './cache-utils';
import { getServerSessionUser } from './auth';

const SESSION_COOKIE_NAME = 'taskmaster_session';
const CURRENT_USER_STORAGE_KEY = 'currentUser';
const AUTH_DB_NAME = 'taskmaster_auth_db';
const AUTH_STORE_NAME = 'session';
const AUTH_IDB_KEY = 'currentUser';
const PERSISTENT_SESSION_MAX_AGE = 400 * 24 * 60 * 60; // 400 days (refreshed automatically)

export function toCompactSessionUser(user: User): User {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    hasPin: Boolean(user.hasPin),
  };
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
        // IndexedDB + session cookie still preserve the session
      }
    }
  }
}

function writeSessionCookie(user: User): void {
  setAppCookie(
    SESSION_COOKIE_NAME,
    JSON.stringify(toCompactSessionUser(user)),
    PERSISTENT_SESSION_MAX_AGE,
    { essential: true }
  );
}

function saveUserToIndexedDb(user: User): Promise<void> {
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
        try {
          const db = request.result;
          const tx = db.transaction(AUTH_STORE_NAME, 'readwrite');
          tx.objectStore(AUTH_STORE_NAME).put(user, AUTH_IDB_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function loadUserFromIndexedDb(): Promise<User | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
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
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(AUTH_STORE_NAME)) {
            resolve(null);
            return;
          }
          const tx = db.transaction(AUTH_STORE_NAME, 'readonly');
          const getReq = tx.objectStore(AUTH_STORE_NAME).get(AUTH_IDB_KEY);
          getReq.onsuccess = () => {
            const result = getReq.result as User | undefined;
            if (result && result.id && result.email) {
              resolve(result);
            } else {
              resolve(null);
            }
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
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains(AUTH_STORE_NAME)) {
            resolve();
            return;
          }
          const tx = db.transaction(AUTH_STORE_NAME, 'readwrite');
          tx.objectStore(AUTH_STORE_NAME).delete(AUTH_IDB_KEY);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      };
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getCurrentUser(): User | null {
  if (typeof window !== 'undefined') {
    const storedUser = localStorage.getItem(CURRENT_USER_STORAGE_KEY);
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser) as User;
        if (parsed && parsed.id) {
          return parsed;
        }
      } catch (error) {
        console.error('Error parsing stored user:', error);
        localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
      }
    }

    const cookieUser = getAppCookie(SESSION_COOKIE_NAME);
    if (cookieUser) {
      try {
        const parsed = JSON.parse(cookieUser) as User;
        if (parsed && parsed.id) {
          writeUserToLocalStorage(parsed);
          return parsed;
        }
      } catch (error) {
        console.error('Error parsing session cookie:', error);
        deleteAppCookie(SESSION_COOKIE_NAME);
      }
    }
  }
  return null;
}

export async function restorePersistedUser(): Promise<User | null> {
  const syncUser = getCurrentUser();
  if (syncUser) {
    // Keep sliding session cookie & IDB backup fresh across visits
    writeSessionCookie(syncUser);
    void saveUserToIndexedDb(syncUser);
    return syncUser;
  }

  const idbUser = await loadUserFromIndexedDb();
  if (idbUser) {
    writeUserToLocalStorage(idbUser);
    writeSessionCookie(idbUser);
    return idbUser;
  }

  try {
    const serverUser = await getServerSessionUser();
    if (serverUser && serverUser.id) {
      writeUserToLocalStorage(serverUser);
      writeSessionCookie(serverUser);
      void saveUserToIndexedDb(serverUser);
      return serverUser;
    }
  } catch {
    // Offline or server unavailable; remain logged out only if no local session existed
  }

  return null;
}

export function setCurrentUser(user: User): void {
  if (typeof window !== 'undefined') {
    writeUserToLocalStorage(user);
    writeSessionCookie(user);
    void saveUserToIndexedDb(user);
    window.dispatchEvent(new Event('storage'));
  }
}

export async function clearCurrentUser(): Promise<void> {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(CURRENT_USER_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    deleteAppCookie(SESSION_COOKIE_NAME);
    clearAllCache();
    await clearUserFromIndexedDb();
    window.dispatchEvent(new Event('storage'));
  }
}
