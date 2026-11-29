'use client';

import { WifiOff } from 'lucide-react';
import { useOffline } from '@/contexts/OfflineContext';

export function OfflineIndicator() {
  const { isOnline } = useOffline();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline Mode — Cached data is being used.</span>
    </div>
  );
}
