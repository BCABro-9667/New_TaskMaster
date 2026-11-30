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
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { ContactSection } from '@/components/landing/ContactSection';
import { restorePersistedUser } from '@/lib/client-auth';

export default function LandingPage() {
  const router = useRouter();
  const [isRedirectingToDashboard, setIsRedirectingToDashboard] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const checkPersistedSession = async () => {
      const user = await restorePersistedUser();
      if (isMounted && user) {
        setIsRedirectingToDashboard(true);
        router.replace('/dashboard');
      }
    };
    void checkPersistedSession();
    return () => {
      isMounted = false;
    };
  }, [router]);

  useEffect(() => {
    document.body.classList.add('hide-cursor');
    return () => {
      document.body.classList.remove('hide-cursor');
    };
  }, []);

  // Prefetch critical resources
  useEffect(() => {
    const prefetchPages = [
      '/login',
      '/register',
      '/dashboard',
      '/notes'
    ];
    
    prefetchPages.forEach(page => {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = page;
      document.head.appendChild(link);
    });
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