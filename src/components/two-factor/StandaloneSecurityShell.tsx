'use client';

import { useT } from '@/i18n/I18nProvider';
import type { PropsWithChildren } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import servixLogo from '@/assets/servix-logo.png';

/**
 * Minimal frame for /security while the portal is gated (payment step, clock-in), since
 * the Security screen must stay reachable whatever the subscription or clock-in state.
 */
const StandaloneSecurityShell = ({ children }: PropsWithChildren) => {
  const t = useT();
  const { logout } = useAuth();

  return (
    <div className='min-h-dvh bg-background px-4 py-6 sm:py-10'>
      <div className='mx-auto flex max-w-2xl items-center justify-between'>
        <div className='flex items-center gap-2'>
          <Image src={servixLogo} alt='Servix OS' width={32} height={32} className='h-8 w-8' />
          <span className='font-display font-bold'>Servix OS</span>
        </div>
        <div className='flex items-center gap-1'>
          <Button variant='ghost' size='sm' asChild>
            <Link href='/dashboard'>
              <ArrowLeft className='h-4 w-4' /> {t('twoFactor.back')}
            </Link>
          </Button>
          <Button variant='ghost' size='sm' onClick={logout}>
            <LogOut className='h-4 w-4' /> {t('auth.signOut')}
          </Button>
        </div>
      </div>
      <main className='mx-auto mt-8 max-w-2xl'>{children}</main>
    </div>
  );
};

export default StandaloneSecurityShell;
