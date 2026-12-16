'use client';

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
}

const EXPIRED_MESSAGE = 'This sign-in attempt has expired. Please sign in again.';

const TwoFactorLoginStep = ({ challenge, onVerified, onCancel }: TwoFactorLoginStepProps) => {
  const [mode, setMode] = useState<TwoFactorCodeMode>('totp');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const verifyMutation = useVerifyTwoFactor();
  const inputRef = useRef<HTMLInputElement>(null);

  const supportsRecovery = challenge.methods.includes('recovery_code');

  useEffect(() => {
    const id = window.setTimeout(() => onCancel(EXPIRED_MESSAGE), challenge.expiresIn * 1000);
    return () => window.clearTimeout(id);
  }, [challenge, onCancel]);

  const submit = async (value: string) => {
    if (verifyMutation.isPending || isLocked) return;
    if (!isCompleteCode(value, mode)) {
      setError(
        mode === 'totp'
          ? 'Enter the 6-digit code from your authenticator app'
          : 'Enter your 10-character recovery code'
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
        <h2 className='font-display text-xl font-bold'>Two-factor authentication</h2>
        <p className='text-sm text-muted-foreground'>
          {mode === 'totp'
            ? 'Open the authenticator app on your phone and enter the 6-digit code shown next to Servix OS.'
            : 'Enter one of the 10 recovery codes you saved when you turned on two-factor authentication. Each code works once.'}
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
            {mode === 'totp' ? 'Authentication code' : 'Recovery code'}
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
          Verify
        </Button>

        <div className='flex items-center justify-between text-sm'>
          <button
            type='button'
            onClick={() => onCancel()}
            disabled={isPending}
            className='inline-flex items-center gap-1 text-muted-foreground hover:text-foreground'
          >
            <ArrowLeft size={14} /> Back to sign in
          </button>
          {supportsRecovery && (
            <button
              type='button'
              onClick={toggleMode}
              disabled={isPending}
              className='font-medium text-primary hover:underline'
            >
              {mode === 'totp' ? 'Use a recovery code' : 'Use authenticator app'}
            </button>
          )}
        </div>

        <details className='group rounded-lg border border-border bg-muted/20 text-start'>
          <summary className='flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground'>
            <HelpCircle size={14} /> Having trouble?
            <ChevronDown size={14} className='ms-auto transition-transform group-open:rotate-180' />
          </summary>
          <ul className='space-y-2 px-3 pb-3 text-xs text-muted-foreground'>
            <li>
              <strong className='text-foreground'>Code rejected?</strong> Codes change every 30
              seconds and each works once. Wait for a fresh one and check your phone&apos;s time
              is set automatically.
            </li>
            <li>
              <strong className='text-foreground'>Lost or changed your phone?</strong> Tap{' '}
              <em>Use a recovery code</em> and enter one of the backup codes you saved.
            </li>
            <li>
              <strong className='text-foreground'>No phone and no recovery codes?</strong> Contact
              Servix OS support. After confirming who you are, they can reset two-factor
              authentication so you can set it up again.
            </li>
            <li>
              This screen expires after {Math.round(challenge.expiresIn / 60)} minutes. If it
              does, just sign in with your password again.
            </li>
          </ul>
        </details>
      </form>
    </motion.div>
  );
};

export default TwoFactorLoginStep;
