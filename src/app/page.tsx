'use client';

import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { HeroSection } from '@/components/landing/HeroSection';
import { AboutSection } from '@/components/landing/AboutSection';
import { FeaturesSection } from '@/components/landing/FeaturesSection';
import { TestimonialsSection } from '@/components/landing/TestimonialsSection';
import { CustomCursor } from '@/components/landing/CustomCursor';
import { AnimatedSection } from '@/components/landing/AnimatedSection';
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ContactSection } from '@/components/landing/ContactSection';
import { getCurrentUser, restorePersistedUser } from '@/lib/client-auth';

export default function LandingPage() {
  const [isRedirectingToDashboard, setIsRedirectingToDashboard] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const syncUser = getCurrentUser();
    if (syncUser) {
      setIsRedirectingToDashboard(true);
      window.location.replace('/dashboard');
      return () => {
        isMounted = false;
      };
    }

    const checkPersistedSession = async () => {
      const user = await restorePersistedUser();
      if (isMounted && user) {
        setIsRedirectingToDashboard(true);
        window.location.replace('/dashboard');
      }
    };
    void checkPersistedSession();
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    document.body.classList.add('hide-cursor');
    return () => {
      document.body.classList.remove('hide-cursor');
    };
  }, []);

  if (isRedirectingToDashboard) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <CustomCursor />
      <LandingNavbar />
      <main className="flex-grow pb-10">
        <AnimatedSection>
          <HeroSection />
        </AnimatedSection>
        <AnimatedSection>
          <AboutSection />
        </AnimatedSection>
        <AnimatedSection>
          <FeaturesSection />
        </AnimatedSection>
        <AnimatedSection>
          <TestimonialsSection />
        </AnimatedSection>
        <AnimatedSection>
          <ContactSection />
        </AnimatedSection>
      </main>
      <LandingFooter />
    </div>
  );
}