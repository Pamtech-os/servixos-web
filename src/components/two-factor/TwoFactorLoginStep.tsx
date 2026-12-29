'use client';

import { rich } from '@/i18n/rich';
import { useT } from '@/i18n/I18nProvider';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, ChevronDown, HelpCircle, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import TwoFactorCodeInput, {
  isCompleteCode,
  type TwoFactorCodeMode,
} from '@/components/two-factor/TwoFactorCodeInput';
import { HttpError, getApiErrorMessage, getApiErrorEnglish } from '@/common/network/http-client';
import { useVerifyTwoFactor } from '@/hooks/mutations/use-two-factor';
import {
  TWO_FACTOR_MESSAGES,
  type SessionData,
  type TwoFactorChallenge,
} from '@/lib/api-client';

interface TwoFactorLoginStepProps {
  challenge: TwoFactorChallenge;
  onVerified: (session: SessionData) => void | Promise<void>;
  /** Back to the password screen; `reason` is shown there when the challenge expired. Keep stable. */
  onCancel: (reason?: string) => void;
  /** Returns true when it handled the error itself (e.g. a suspended account). */
  onError?: (err: unknown) => boolean;
}

const TwoFactorLoginStep = ({
  challenge,
  onVerified,
  onCancel,
  onError,
}: TwoFactorLoginStepProps) => {
  const t = useT();
  const [mode, setMode] = useState<TwoFactorCodeMode>('totp');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const verifyMutation = useVerifyTwoFactor();
  const inputRef = useRef<HTMLInputElement>(null);

  const supportsRecovery = challenge.methods.includes('recovery_code');

  useEffect(() => {
    const id = window.setTimeout(
      () => onCancel(t('twoFactor.expired')),
      challenge.expiresIn * 1000
    );
    return () => window.clearTimeout(id);
  }, [challenge, onCancel, t]);

  const submit = async (value: string) => {
    if (verifyMutation.isPending || isLocked) return;
    if (!isCompleteCode(value, mode)) {
      setError(
        mode === 'totp'
          ? t('twoFactor.enterTotp')
          : t('twoFactor.enterRecovery')
      );
      return;
    }

    setError('');
    try {
      const session = await verifyMutation.mutateAsync({
        challengeToken: challenge.challengeToken,
        code: value,
      });
      await onVerified(session);
    } catch (err) {
      if (onError?.(err)) return;
      const message = getApiErrorMessage(err);
      const status = err instanceof HttpError ? err.status : null;

      if (status === 401 && getApiErrorEnglish(err) !== TWO_FACTOR_MESSAGES.invalidCode) {
        onCancel(message);
        return;
      }
      if (status === 429) setIsLocked(true);
      setError(message);
      setCode('');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const handleChange = (value: string) => {
    setCode(value);
    if (error && !isLocked) setError('');
    if (mode === 'totp' && value.length === 6) void submit(value);
  };

  const toggleMode = () => {
    setMode((m) => (m === 'totp' ? 'recovery' : 'totp'));
    setCode('');
    if (!isLocked) setError('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const isPending = verifyMutation.isPending;

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      className='space-y-5'
    >
      <div className='space-y-2 text-center'>
        <ShieldCheck className='mx-auto h-10 w-10 text-primary' />
        <h2 className='font-display text-xl font-bold'>{t('twoFactor.title')}</h2>
        <p className='text-sm text-muted-foreground'>
          {mode === 'totp'
            ? t('twoFactor.loginTotpHelp')
            : t('twoFactor.loginRecoveryHelp')}
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(code);
        }}
        className='space-y-4'
      >
        <div className='space-y-2'>
          <Label htmlFor='two-factor-code' className='sr-only'>
            {mode === 'totp' ? t('twoFactor.authCode') : t('twoFactor.recoveryCode')}
          </Label>
          <TwoFactorCodeInput
            ref={inputRef}
            id='two-factor-code'
            mode={mode}
            value={code}
            onChange={handleChange}
            error={error}
            disabled={isPending || isLocked}
            autoFocus
          />
        </div>

        <Button
          type='submit'
          className='gradient-bg w-full text-primary-foreground'
          size='lg'
          disabled={isPending || isLocked || !isCompleteCode(code, mode)}
        >
          {isPending && <Loader2 size={16} className='animate-spin' />}
          {t('twoFactor.verify')}
        </Button>

        <div className='flex items-center justify-between text-sm'>
          <button
            type='button'
            onClick={() => onCancel()}
            disabled={isPending}
            className='inline-flex items-center gap-1 text-muted-foreground hover:text-foreground'
          >
            <ArrowLeft size={14} /> {t('twoFactor.backToSignIn')}
          </button>
          {supportsRecovery && (
            <button
              type='button'
              onClick={toggleMode}
              disabled={isPending}
              className='font-medium text-primary hover:underline'
            >
              {mode === 'totp' ? t('twoFactor.useRecovery') : t('twoFactor.useApp')}
            </button>
          )}
        </div>

        <details className='group rounded-lg border border-border bg-muted/20 text-start'>
          <summary className='flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground'>
            <HelpCircle size={14} /> {t('twoFactor.trouble')}
            <ChevronDown size={14} className='ms-auto transition-transform group-open:rotate-180' />
          </summary>
          <ul className='space-y-2 px-3 pb-3 text-xs text-muted-foreground'>
            <li>
              <strong className='text-foreground'>{t('twoFactor.rejectedTitle')}</strong>{' '}
              {t('twoFactor.rejectedBody')}
            </li>
            <li>
              <strong className='text-foreground'>{t('twoFactor.lostTitle')}</strong>{' '}
              {rich(t('twoFactor.lostBody'), { use: <em>{t('twoFactor.useRecovery')}</em> })}
            </li>
            <li>
              <strong className='text-foreground'>{t('twoFactor.noneTitle')}</strong>{' '}
              {t('twoFactor.noneBody')}
            </li>
            <li>
              {t('twoFactor.screenExpires', { minutes: Math.round(challenge.expiresIn / 60) })}
            </li>
          </ul>
        </details>
      </form>
    </motion.div>
  );
};

export default TwoFactorLoginStep;
