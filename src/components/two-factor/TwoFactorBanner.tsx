'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, ShieldAlert, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTwoFactorStatus } from '@/hooks/queries/use-two-factor';

const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const snoozeKey = (userId: string) => `servixos-2fa-banner-snoozed-until:${userId}`;

function readSnoozedUntil(userId: string | undefined): number {
  if (!userId || typeof window === 'undefined') return 0;
  return Number(localStorage.getItem(snoozeKey(userId))) || 0;
}

/** Slim, dismissible nudge shown until the signed-in user turns on 2FA. */
const TwoFactorBanner = () => {
  const { auth } = useAuth();
  const userId = auth.user?.id;
  const pathname = usePathname();
  const { data: status } = useTwoFactorStatus();
  const [snoozedUntil, setSnoozedUntil] = useState(() => readSnoozedUntil(userId));

  if (!status || status.enabled || pathname === '/security' || Date.now() < snoozedUntil) {
    return null;
  }

  const snooze = () => {
    const until = Date.now() + SNOOZE_MS;
    if (userId) localStorage.setItem(snoozeKey(userId), String(until));
    setSnoozedUntil(until);
  };

  return (
    <div
      role='status'
      className='flex items-center gap-3 border-b border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-xs sm:px-4 sm:text-sm'
    >
      <span className='flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400'>
        <ShieldAlert size={14} />
      </span>
      <p className='min-w-0 flex-1 text-muted-foreground'>
        <span className='font-medium text-foreground'>Secure your account.</span>{' '}
        <span className='hidden sm:inline'>
          Turn on two-factor authentication so only you can sign in, even if your password leaks.
          It takes about 2 minutes.
        </span>
        <span className='sm:hidden'>Turn on two-factor authentication.</span>
      </p>
      <Link
        href='/security?setup=1'
        className='inline-flex shrink-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90'
      >
        Set up <ArrowRight size={12} />
      </Link>
      <button
        type='button'
        onClick={snooze}
        aria-label='Remind me later'
        title='Remind me later'
        className='shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
      >
        <X size={14} />
      </button>
    </div>
  );
};

export default TwoFactorBanner;
