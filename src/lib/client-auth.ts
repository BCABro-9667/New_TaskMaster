// This file contains client-side utility functions for managing user authentication state in localStorage and cookies.
// It is NOT marked with 'use server';

import type { User } from '@/types';
import { clearAllCache, deleteAppCookie, getAppCookie, setAppCookie } from './cache-utils';

const SESSION_COOKIE_NAME = 'taskmaster_session';

function toCompactCookieUser(user: User): User {
  return {
    ...user,
    profileImageUrl:
      user.profileImageUrl && user.profileImageUrl.startsWith('data:') && user.profileImageUrl.length > 512
        ? undefined
        : user.profileImageUrl,
    backgroundImageUrl:
      user.backgroundImageUrl && user.backgroundImageUrl.startsWith('data:') && user.backgroundImageUrl.length > 512
        ? undefined
        : user.backgroundImageUrl,
  };
}

export function getCurrentUser(): User | null {
  if (typeof window !== 'undefined') {
    const storedUser = localStorage.getItem('currentUser');
    if (storedUser) {
      try {
        return JSON.parse(storedUser) as User;
      } catch (error) {
        console.error("Error parsing stored user:", error);
        localStorage.removeItem('currentUser');
      }
    }

    const cookieUser = getAppCookie(SESSION_COOKIE_NAME);
    if (cookieUser) {
      try {
        const parsed = JSON.parse(cookieUser) as User;
        if (parsed && parsed.id) {
          localStorage.setItem('currentUser', JSON.stringify(parsed));
          return parsed;
        }
      } catch (error) {
        console.error("Error parsing session cookie:", error);
        deleteAppCookie(SESSION_COOKIE_NAME);
      }
    }
  }
  return null;
}

export function setCurrentUser(user: User): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('currentUser', JSON.stringify(user));
    setAppCookie(SESSION_COOKIE_NAME, JSON.stringify(toCompactCookieUser(user)));
    window.dispatchEvent(new Event('storage'));
  }
}

export function clearCurrentUser(): void {
  if (typeof window !== 'undefined') {
    localStorage.removeItem('currentUser');
    deleteAppCookie(SESSION_COOKIE_NAME);
    clearAllCache();
    window.dispatchEvent(new Event('storage'));
  }
}
