'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface OfflineContextType {
  isOnline: boolean;
  isOnlineOnly: boolean;
  setIsOnlineOnly: (onlineOnly: boolean) => void;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export function OfflineProvider({ children }: { children: ReactNode }) {
  const [isOnline, setIsOnline] = useState(true);
  const [isOnlineOnly, setIsOnlineOnly] = useState(false);

  useEffect(() => {
    // Check initial online status
    setIsOnline(navigator.onLine);
    
    // Listen for online/offline events
    const handleOnline = () => {
      setIsOnline(true);
      // When coming back online, try to sync any offline changes
      window.dispatchEvent(new Event('online'));
    };
    const handleOffline = () => {
      setIsOnline(false);
      // When going offline, notify the app
      window.dispatchEvent(new Event('offline'));
    };
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const value = {
    isOnline,
    isOnlineOnly,
    setIsOnlineOnly,
  };

  return (
    <OfflineContext.Provider value={value}>
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const context = useContext(OfflineContext);
  if (context === undefined) {
    throw new Error('useOffline must be used within an OfflineProvider');
  }
  return context;
}