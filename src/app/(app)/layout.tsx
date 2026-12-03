
'use client';

import { Navbar } from '@/components/shared/Navbar';
import {
  AUTH_STATE_CHANGED_EVENT,
  getCurrentUser,
  restorePersistedUser,
} from '@/lib/client-auth'; // Updated import
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LoadingBarProvider } from '@/hooks/use-loading-bar';
import type { User } from '@/types';
import { AppLayoutClient } from '@/components/shared/AppLayoutClient';

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  // Initialize currentUser to null to ensure server and client initial render match
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthCheckComplete, setIsAuthCheckComplete] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const verifySession = async () => {
      const user = await restorePersistedUser();
      if (!isMounted) return;
      if (!user) {
        router.replace('/login');
      } else {
        setCurrentUser(user);
      }
      setIsAuthCheckComplete(true);
    };
    void verifySession();
    return () => {
      isMounted = false;
    };
  }, [router]);
  
  useEffect(() => {
    let isMounted = true;
    const syncAuth = async () => {
      const syncUser = getCurrentUser();
      if (syncUser) {
        if (isMounted) setCurrentUser(syncUser);
        return;
      }
      const restored = await restorePersistedUser();
      if (!isMounted) return;
      setCurrentUser(restored);
      if (!restored) {
        router.replace('/');
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void restorePersistedUser().then((user) => {
          if (isMounted && user) {
            setCurrentUser(user);
          }
        });
      }
    };

    window.addEventListener('storage', syncAuth);
    window.addEventListener(AUTH_STATE_CHANGED_EVENT, syncAuth);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      isMounted = false;
      window.removeEventListener('storage', syncAuth);
      window.removeEventListener(AUTH_STATE_CHANGED_EVENT, syncAuth);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [router]);

  if (!isAuthCheckComplete) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }
  
  if (!currentUser) {
    return null; // or a minimal loader, as the redirect is in progress
  }
  
  return (
    <LoadingBarProvider>
       <AppLayoutClient user={currentUser}>
        {children}
       </AppLayoutClient>
    </LoadingBarProvider>
  );
}
