
'use client';

import { RegisterForm } from '@/components/auth/RegisterForm';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react'; 
import { useRouter } from 'next/navigation';
import { getCurrentUser, restorePersistedUser } from '@/lib/client-auth';
import { Loader2 } from 'lucide-react';
import Image from 'next/image';
import logo from '@/components/shared/logo.png';

export default function RegisterPage() {
  const router = useRouter();
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const checkAuth = async () => {
      const user = getCurrentUser() || (await restorePersistedUser());
      if (!isMounted) return;
      if (user) {
        router.replace('/dashboard');
      } else {
        setCheckingAuth(false);
      }
    };
    void checkAuth();
    return () => {
      isMounted = false;
    };
  }, [router]);

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-[5%] py-4">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-[5%] py-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <div className="mb-4 flex justify-center">
            <UserPlus className="h-12 w-12 text-primary" />
          </div>
          <CardTitle className="text-3xl font-headline">Create your Account</CardTitle>
          <CardDescription>Join TaskMaster and start organizing your work.</CardDescription>
        </CardHeader>
        <CardContent>
          <RegisterForm />
        </CardContent>
      </Card>
    </div>
  );
}
