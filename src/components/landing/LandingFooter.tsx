'use client';

import { COOKIE_BANNER_OPEN_EVENT } from '@/components/shared/CookieConsentBanner';

export function LandingFooter() {
  const handleOpenCookiePreferences = () => {
    window.dispatchEvent(new Event(COOKIE_BANNER_OPEN_EVENT));
  };

  return (
    <footer className="relative border-t border-border/40 bg-background pt-5 pb-4">
      <div className="w-full px-[5%] flex flex-col items-center justify-center gap-2">
        <p className="text-sm text-muted-foreground text-center">
          &copy; {new Date().getFullYear()} TaskMaster. All rights reserved.
        </p>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>Developed by Avdhesh Kumar.</span>
          <span aria-hidden="true">•</span>
          <button
            type="button"
            onClick={handleOpenCookiePreferences}
            className="underline underline-offset-4 hover:text-primary transition-colors"
          >
            Cookie Preferences
          </button>
        </div>
      </div>
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-full">
         <svg width="30" height="15" viewBox="0 0 30 15" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M15 0L30 15H0L15 0Z" fill="hsl(var(--primary))"/>
        </svg>
      </div>
    </footer>
  );
}
