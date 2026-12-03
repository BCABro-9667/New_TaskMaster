'use client';

import { ThemeProvider } from "next-themes";
import { ReactQueryProvider } from '@/lib/react-query-provider';
import { useEffect } from 'react';
import { syncOfflineChanges } from '@/lib/offline-sync';
import { OfflineProvider } from '@/contexts/OfflineContext';
import { OfflineIndicator } from '@/components/shared/OfflineIndicator';
import { CookieConsentBanner } from '@/components/shared/CookieConsentBanner';
import emailjs from '@emailjs/browser';

export function AppProviders({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  useEffect(() => {
    // Request persistent origin storage so installed PWA auth & data survive app swipes
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }

    // Initialize EmailJS
    emailjs.init('_cWbp6XU7bcCojDbF'); // Public Key

    // Performance optimizations
    const images = document.querySelectorAll('img');
    images.forEach(img => {
      img.setAttribute('loading', 'lazy');
    });

    const handleLoadMetrics = () => {
      const perfData = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      if (perfData) {
        console.log(`Page load time: ${perfData.loadEventEnd - perfData.fetchStart}ms`);
      }
    };

    if ('performance' in window) {
      if (document.readyState === 'complete') {
        handleLoadMetrics();
      } else {
        window.addEventListener('load', handleLoadMetrics);
      }
    }

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'SYNC_OFFLINE_DATA') {
        console.log('Received sync message from service worker. Triggering sync.');
        syncOfflineChanges();
      }
    };

    const registerServiceWorker = () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then(registration => {
          console.log('Service Worker registered with scope:', registration.scope);
        })
        .catch(error => {
          console.error('Service Worker registration failed:', error);
        });
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      if (document.readyState === 'complete') {
        registerServiceWorker();
      } else {
        window.addEventListener('load', registerServiceWorker);
      }
    }

    // Attempt to sync any offline changes when the app loads
    syncOfflineChanges();

    // Add an event listener to sync when the app comes back online
    const handleOnline = () => {
      console.log('App is back online. Attempting to sync offline changes...');
      syncOfflineChanges();
    };
    
    window.addEventListener('online', handleOnline);
    
    const handleDataChange = () => {
      console.log('Data changed event received.');
    };
    window.addEventListener('datachanged', handleDataChange);
    
    return () => {
      window.removeEventListener('load', handleLoadMetrics);
      window.removeEventListener('load', registerServiceWorker);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      }
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('datachanged', handleDataChange);
    };
  }, []);

  return (
    <ReactQueryProvider>
      <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
        <OfflineProvider>
          {children}
          <OfflineIndicator />
          <CookieConsentBanner />
        </OfflineProvider>
      </ThemeProvider>
    </ReactQueryProvider>
  );
}