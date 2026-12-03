'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Menu } from 'lucide-react';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { PWAInstallButton } from '@/components/shared/PWAInstallButton';
import {
  Sheet,
  SheetContent,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { useEffect, useState } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import logo from '@/components/shared/logo.png';
import mockupImg from './1.png';

const navLinks = [
  { href: '#hero', label: 'Home' },
  { href: '#about', label: 'About' },
  { href: '#features', label: 'Features' },
  { href: '#testimonials', label: 'Testimonials' },
];

export function LandingNavbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeAuthTab, setActiveAuthTab] = useState<'login' | 'register'>('login');
  const router = useRouter();

  useEffect(() => {
    const handleOpenAuthModal = (event: Event) => {
      const customEvent = event as CustomEvent<{ tab?: 'login' | 'register' }>;
      setActiveAuthTab(customEvent.detail?.tab === 'register' ? 'register' : 'login');
      setIsAuthModalOpen(true);
    };
    window.addEventListener('open-auth-modal', handleOpenAuthModal);
    return () => window.removeEventListener('open-auth-modal', handleOpenAuthModal);
  }, []);

  const openAuthModal = (tab: 'login' | 'register') => {
    setActiveAuthTab(tab);
    setIsAuthModalOpen(true);
  };

  const handleAuthSuccess = () => {
    setIsAuthModalOpen(false);
    router.push('/dashboard');
    router.refresh();
  };

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex h-16 w-full px-[5%] items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-xl font-semibold text-primary">
            <Image src={logo} alt="TaskMaster Logo" width={28} height={28} />
            <span className="font-headline">TaskMaster</span>
          </Link>

          <nav className="hidden md:flex gap-6 items-center">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                className="relative py-1 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-primary after:absolute after:bottom-0 after:left-0 after:h-[2px] after:w-full after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-200 hover:after:scale-x-100"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <ThemeToggle />
            <div className="hidden md:flex items-center gap-2">
              <Button variant="outline" onClick={() => openAuthModal('login')} className="rounded-full">Login</Button>
              <Button onClick={() => openAuthModal('register')} className="rounded-full btn-landing-gradient">Sign Up</Button>
            </div>
            <div className="md:hidden">
              <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon">
                    <Menu className="h-5 w-5" />
                    <span className="sr-only">Toggle Menu</span>
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-[280px] sm:w-[320px]">
                  <div className="flex flex-col h-full p-6">
                    <Link href="/" className="mb-8 flex items-center gap-2 text-lg font-semibold text-primary" onClick={() => setIsMobileMenuOpen(false)}>
                      <Image src={logo} alt="TaskMaster Logo" width={24} height={24} />
                      <span className="font-headline">TaskMaster</span>
                    </Link>
                    <nav className="flex flex-col gap-4">
                      {navLinks.map((link) => (
                        <Link
                          key={link.label}
                          href={link.href}
                          className="text-md font-medium text-muted-foreground transition-colors hover:text-primary py-2"
                          onClick={() => setIsMobileMenuOpen(false)}
                        >
                          {link.label}
                        </Link>
                      ))}
                    </nav>
                    <div className="mt-auto flex flex-col gap-2">
                      <Button variant="outline" className="w-full rounded-full" onClick={() => { setIsMobileMenuOpen(false); openAuthModal('login'); }}>Login</Button>
                      <Button className="w-full rounded-full btn-landing-gradient" onClick={() => { setIsMobileMenuOpen(false); openAuthModal('register'); }}>Sign Up</Button>
                    </div>
                  </div>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </div>
      </header>

      {/* Unified Borderless Auth Modal (60% width on desktop with mockup, form-only on mobile) */}
      <Dialog open={isAuthModalOpen} onOpenChange={setIsAuthModalOpen}>
        <DialogContent className="w-[92vw] sm:w-[92vw] md:w-[60vw] max-w-[92vw] md:max-w-[60vw] p-0 border-0 outline-none ring-0 focus:outline-none focus-visible:outline-none overflow-hidden gap-0 rounded-2xl shadow-2xl bg-background">
          <DialogTitle className="sr-only">
            {activeAuthTab === 'login' ? 'Log in to TaskMaster' : 'Create a TaskMaster account'}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Switch between login and registration tabs to access your workspace.
          </DialogDescription>

          <div className="grid grid-cols-1 md:grid-cols-2 min-h-[480px]">
            {/* Left Side: App Mockup (desktop only) */}
            <div className="hidden md:flex flex-col justify-between bg-gradient-to-br from-primary/15 via-primary/5 to-accent/15 p-8 relative overflow-hidden">
              <div className="space-y-3 z-10">
                <div className="flex items-center gap-2 text-primary font-semibold">
                  <Image src={logo} alt="TaskMaster Logo" width={28} height={28} />
                  <span className="font-headline text-xl">TaskMaster</span>
                </div>
                <h3 className="text-2xl font-bold font-headline leading-tight text-foreground">
                  Organize tasks, notes, and links in one workspace.
                </h3>
                <p className="text-sm text-muted-foreground">
                  Pin priorities, collaborate with assignees, and stay ahead of every deadline.
                </p>
              </div>
              <div className="relative mt-6 flex items-center justify-center">
                <Image
                  src={mockupImg}
                  alt="TaskMaster Workspace Preview"
                  className="w-full h-56 object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
            </div>

            {/* Right Side: Tabbed Login & Register Forms */}
            <div className="p-6 pt-12 sm:p-8 sm:pt-10 flex flex-col justify-center bg-background">
              <Tabs
                value={activeAuthTab}
                onValueChange={(value) => setActiveAuthTab(value as 'login' | 'register')}
                className="w-full"
              >
                <TabsList className="grid w-full grid-cols-2 mb-6">
                  <TabsTrigger value="login">Login</TabsTrigger>
                  <TabsTrigger value="register">Register</TabsTrigger>
                </TabsList>

                <TabsContent value="login" className="mt-0 space-y-2">
                  <div className="mb-2">
                    <h2 className="text-2xl font-bold font-headline">Welcome Back</h2>
                    <p className="text-sm text-muted-foreground">
                      Log in to TaskMaster to manage your tasks.
                    </p>
                  </div>
                  <LoginForm onSuccess={handleAuthSuccess} />
                </TabsContent>

                <TabsContent value="register" className="mt-0 space-y-2">
                  <div className="mb-2">
                    <h2 className="text-2xl font-bold font-headline">Create Account</h2>
                    <p className="text-sm text-muted-foreground">
                      Join TaskMaster and start organizing your work.
                    </p>
                  </div>
                  <RegisterForm onSuccess={handleAuthSuccess} />
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
