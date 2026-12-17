'use client';

import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { KeyRound, LogOut } from 'lucide-react';
import PasswordUpdateForm from '@/components/password/PasswordUpdateForm';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n/I18nProvider';

/**
 * Replaces the portal once a password is past its monthly update grace
 * period: every business route refuses with PASSWORD_EXPIRED until it changes.
 */
const PasswordUpdateGate = () => {
  const router = useRouter();
  const { auth, logout } = useAuth();
  const t = useT();
  const firstName = auth.user?.firstName ?? null;

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  return (
    <div className='flex min-h-dvh items-center justify-center bg-background p-4'>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className='w-full max-w-md space-y-6 rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8'
        role='dialog'
        aria-modal='true'
        aria-labelledby='password-gate-title'
      >
        <div className='space-y-1.5 text-center'>
          <span className='mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400'>
            <KeyRound size={26} />
          </span>
          <h1 id='password-gate-title' className='font-display text-xl font-bold'>
            {firstName
              ? t('passwordReminder.gateTitleNamed', { name: firstName })
              : t('passwordReminder.gateTitle')}
          </h1>
          <p className='text-sm text-muted-foreground'>{t('passwordReminder.gateBody')}</p>
        </div>
        <PasswordUpdateForm stacked submitLabel={t('passwordReminder.gateSubmit')} />
        <div className='flex justify-center'>
          <button
            type='button'
            onClick={handleLogout}
            className='inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
          >
            <LogOut size={13} />
            {t('sidebar.signOut')}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default PasswordUpdateGate;
