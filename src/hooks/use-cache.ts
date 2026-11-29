'use client';

import { useCallback, useEffect, useState } from 'react';
import { useOffline } from '@/contexts/OfflineContext';
import { getCache, setCache, clearCache, clearAllCache } from '@/lib/cache-utils';

export function useCache() {
  const { isOnline, isOnlineOnly, setIsOnlineOnly } = useOffline();
  const [cacheStatus, setCacheStatus] = useState({ items: 0 });

  // Update cache status when it changes
  useEffect(() => {
    const updateCacheStatus = () => {
      if (typeof window !== 'undefined') {
        const cacheKeys = Object.keys(localStorage).filter(key => key.startsWith('taskmaster_cache_'));
        setCacheStatus({ items: cacheKeys.length });
      }
    };

    updateCacheStatus();
    
    // Listen for storage changes
    window.addEventListener('storage', updateCacheStatus);
    
    return () => {
      window.removeEventListener('storage', updateCacheStatus);
    };
  }, []);

  const getCachedData = useCallback(<T>(key: string): T | null => {
    // If online-only mode is enabled, don't use cache
    if (isOnlineOnly) {
      return null;
    }
    
    return getCache<T>(key);
  }, [isOnlineOnly]);

  const setCachedData = useCallback(<T>(key: string, data: T): void => {
    // Always cache data for offline access, regardless of online status
    setCache<T>(key, data, 24 * 60 * 60 * 1000); // 24 hours
  }, []);

  const clearCachedData = useCallback((key: string): void => {
    clearCache(key);
  }, []);

  const clearAllCachedData = useCallback((): void => {
    clearAllCache();
  }, []);

  return {
    isOnline,
    isOnlineOnly,
    setIsOnlineOnly,
    cacheStatus,
    getCachedData,
    setCachedData,
    clearCachedData,
    clearAllCachedData,
  };
}