'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Clock, Loader2, LogOut, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useClock } from '@/contexts/ClockContext';


/**
 * Replaces the portal for an employee who is clocked out: every business route refuses with
 * CLOCK_IN_REQUIRED until they clock in. Owners never see it.
 */
export default function ClockInGate() {
  const { t, language } = useI18n();
  const timeFormatter = useMemo(
    () => new Intl.DateTimeFormat(language, { weekday: 'long', hour: 'numeric', minute: '2-digit' }),
    [language]
  );
  const router = useRouter();
  const { auth, logout } = useAuth();
  const { clockIn, isActionPending, isClockAvailable, employeeName } = useClock();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const firstName = employeeName?.split(' ')[0] ?? auth.user?.firstName ?? null;

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className='flex min-h-dvh items-center justify-center bg-background p-4'>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className='w-full max-w-sm space-y-6 rounded-2xl border border-border bg-card p-6 text-center shadow-xl sm:p-8'
        role='dialog'
        aria-modal='true'
        aria-labelledby='clock-in-gate-title'
      >
        <span className='mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'>
          <Clock size={26} />
        </span>
        <div className='space-y-1.5'>
          <h1 id='clock-in-gate-title' className='font-display text-xl font-bold'>
            {firstName ? t('clockGate.welcomeName', { name: firstName }) : t('clockGate.welcome')}
          </h1>
          <p className='text-sm text-muted-foreground'>
            {t('clockGate.body')}
          </p>
          <p className='text-xs text-muted-foreground'>{timeFormatter.format(now)}</p>
        </div>
        <Button
          size='lg'
          className='w-full gap-2 bg-emerald-600 text-primary-foreground hover:bg-emerald-700'
          onClick={() => void clockIn()}
          disabled={isActionPending || !isClockAvailable}
          autoFocus
        >
          {isActionPending || !isClockAvailable ? (
            <Loader2 size={16} className='animate-spin' />
          ) : (
            <Clock size={16} />
          )}
          {t('clockGate.clockIn')}
        </Button>
        <div className='flex items-center justify-center gap-4'>
          <Link
            href='/security'
            className='inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
          >
            <Lock size={12} /> {t('clockGate.security')}
          </Link>
          <button
            type='button'
            onClick={handleLogout}
            className='inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
          >
            <LogOut size={12} /> {t('clockGate.logOut')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
