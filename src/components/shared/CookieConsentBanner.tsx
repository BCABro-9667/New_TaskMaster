'use client';

import { useEffect, useState } from 'react';
import { Cookie } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  COOKIE_CONSENT_CHANGED_EVENT,
  restoreCookieConsent,
  setCookieConsent,
  shouldShowCookieBanner,
} from '@/lib/cookie-consent';
import { getCurrentUser, setCurrentUser } from '@/lib/client-auth';
import {
  getShowPendingTasksHeaderSetting,
  setShowPendingTasksHeaderSetting,
} from '@/lib/cache-utils';

export const COOKIE_BANNER_OPEN_EVENT = 'taskmaster:open-cookie-banner';

export function CookieConsentBanner() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const checkConsent = async () => {
      const consent = await restoreCookieConsent();
      if (isMounted) {
        setIsVisible(shouldShowCookieBanner(consent));
      }
    };

    void checkConsent();

    const handleConsentChange = async () => {
      const consent = await restoreCookieConsent();
      if (isMounted) {
        setIsVisible(shouldShowCookieBanner(consent));
      }
    };

    const handleOpenBanner = () => {
      if (isMounted) {
        setIsVisible(true);
      }
    };

    window.addEventListener(COOKIE_CONSENT_CHANGED_EVENT, handleConsentChange);
    window.addEventListener(COOKIE_BANNER_OPEN_EVENT, handleOpenBanner);
    return () => {
      isMounted = false;
      window.removeEventListener(
        COOKIE_CONSENT_CHANGED_EVENT,
        handleConsentChange
      );
      window.removeEventListener(COOKIE_BANNER_OPEN_EVENT, handleOpenBanner);
    };
  }, []);

  if (!isVisible) {
    return null;
  }

  const handleAccept = () => {
    setCookieConsent('accepted');
    const user = getCurrentUser();
    if (user) {
      setCurrentUser(user);
    }
    setShowPendingTasksHeaderSetting(getShowPendingTasksHeaderSetting());
    setIsVisible(false);
  };

  const handleReject = () => {
    setCookieConsent('rejected');
    setIsVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie preferences"
      aria-modal="false"
      className="fixed bottom-4 inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-2xl z-[60] rounded-2xl border border-border bg-card/95 backdrop-blur-md p-4 sm:p-5 shadow-2xl"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-start gap-3 flex-1">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Cookie className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground">
              Cookies &amp; Storage Preferences
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              We use essential storage to keep you signed in until you log out,
              and optional cookies to remember preferences and speed up loading.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleReject}
            className="rounded-lg"
          >
            Reject
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleAccept}
            className="rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
          >
            Accept
          </Button>
        </div>
      </div>
    </div>
  );
}
