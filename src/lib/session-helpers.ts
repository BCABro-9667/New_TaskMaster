import type { User } from '@/types';

export const AUTH_STATE_CHANGED_EVENT = 'taskmaster:auth-changed';
export const AUTH_CACHE_NAME = 'taskmaster-auth-v1';
export const AUTH_CACHE_REQUEST_URL = '/__taskmaster_session__';
export const AUTH_EXPLICIT_LOGOUT_STORAGE_KEY = 'taskmaster_explicit_logout';
export const PERSISTENT_SESSION_MAX_AGE_SECONDS = 400 * 24 * 60 * 60; // 400 days (browser max)

export function toCompactSessionUser(user: User): User {
  return {
    id: String(user.id),
    email: String(user.email),
    name: user.name ? String(user.name) : '',
    hasPin: Boolean(user.hasPin),
  };
}

export function parseStoredSessionUser(raw: unknown): User | null {
  if (!raw) return null;

  let candidate: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      candidate = JSON.parse(trimmed);
    } catch {
      return null;
    }
  }

  if (!candidate || typeof candidate !== 'object') return null;
  const record = candidate as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id.trim() : '';
  const email = typeof record.email === 'string' ? record.email.trim() : '';

  if (!id || !email) return null;

  return {
    id,
    email,
    name: typeof record.name === 'string' ? record.name : '',
    profileImageUrl:
      typeof record.profileImageUrl === 'string' ? record.profileImageUrl : undefined,
    backgroundImageUrl:
      typeof record.backgroundImageUrl === 'string' ? record.backgroundImageUrl : undefined,
    hasPin: Boolean(record.hasPin),
  };
}

export function isExplicitLogoutMarked(rawFlag: string | null | undefined): boolean {
  return rawFlag === '1' || rawFlag === 'true';
}

export function shouldRestoreSession(explicitLogoutMarked: boolean): boolean {
  return !explicitLogoutMarked;
}
