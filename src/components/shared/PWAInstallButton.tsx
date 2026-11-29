'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePWAInstall } from '@/hooks/use-pwa-install';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={install}
        className="gap-1.5"
        aria-label="Install TaskMaster App"
      >
        <Download className="h-4 w-4" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          className="gap-1.5"
          aria-label="Install TaskMaster on iOS"
        >
          <Download className="h-4 w-4" />
          <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
        </Button>

        <Dialog open={showIOSGuide} onOpenChange={setShowIOSGuide}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Install on iPhone / iPad</DialogTitle>
              <DialogDescription>
                Add TaskMaster to your home screen for quick app access.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 text-sm text-muted-foreground">
              <p>
                1. Tap the <strong className="text-foreground">Share</strong>{' '}
                button in Safari.
              </p>
              <p>
                2. Scroll down and tap{' '}
                <strong className="text-foreground">Add to Home Screen</strong>.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full"
            >
              Close
            </Button>
          </DialogContent>
        </Dialog>
      </>
    );
  }

  return null;
}
