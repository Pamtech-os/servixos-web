'use client';

import { useT } from '@/i18n/I18nProvider';
import {
  useState,
  useEffect,
  type ClipboardEvent as ReactClipboardEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { motion } from 'framer-motion';
import { KeyRound, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HttpError, getApiErrorMessage } from '@/common/network/http-client';

const OTP_LENGTH = 6;

interface OtpVerifyProps {
  email: string;
  /** Called with the verified OTP code on success. */
  onVerified: (otp: string) => void;
  onBack?: () => void;
  title?: string;
  description?: string;
  /**
   * If provided, called with the entered code before `onVerified`.
   * Should throw an Error (with a user-facing message) on failure.
   * If omitted, the OTP is accepted locally without a server round-trip.
   */
  onVerify?: (otp: string) => Promise<void>;
  /**
   * If provided, called when the user clicks "Resend Code". A 400 from `onVerify` unlocks it
   * at once and repeats it beside the error: the reset-password API cancels a code after 5 wrong
   * tries and then refuses even the right one, so waiting out the countdown would strand the user.
   */
  onResend?: () => Promise<void>;
  /**
   * If provided, a 400 from `onVerify` also offers a "Start over" link. Signup uses it because
   * an unverified signup is dropped after 24 hours, and the API then answers with the same
   * "Invalid or expired" 400 as a mistyped code.
   */
  onStartOver?: () => void;
}

const OtpVerify = ({
  email,
  onVerified,
  onBack,
  title,
  description,
  onVerify,
  onResend,
  onStartOver,
}: OtpVerifyProps) => {
  const t = useT();
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState('');
  const [mayBeExpired, setMayBeExpired] = useState(false);
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(120);
  const [canResend, setCanResend] = useState(false);
  const canSubmit = otp.every((d) => d.length === 1);

  useEffect(() => {
    if (countdown <= 0) {
      setCanResend(true);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleResend = async () => {
    if (!canResend || loading) return;
    setLoading(true);
    try {
      if (onResend) await onResend();
      setCountdown(120);
      setCanResend(false);
      setOtp(['', '', '', '', '', '']);
      setOtpError('');
      setMayBeExpired(false);
    } catch (err) {
      setOtpError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (code: string) => {
    if (loading) return;
    if (code.length !== 6) {
      setOtpError(t('otp.allDigits'));
      return;
    }
    setLoading(true);
    try {
      if (onVerify) await onVerify(code);
      onVerified(code);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : null;
      setOtpError(
        status === 429 ? t('otp.tooMany') : getApiErrorMessage(err)
      );
      setMayBeExpired(status === 400);
      if (status === 400) setCanResend(true);
      setOtp(['', '', '', '', '', '']);
      document.getElementById('otp-field-0')?.focus();
    } finally {
      setLoading(false);
    }
  };

  // Writes digits into the boxes from `index` on, so pasted or autofilled codes fill every box.
  const fillFrom = (index: number, digits: string) => {
    const next = [...otp];
    const chars = digits.slice(0, OTP_LENGTH - index).split('');
    chars.forEach((d, i) => {
      next[index + i] = d;
    });
    setOtp(next);
    setOtpError('');
    const lastFilled = index + chars.length - 1;
    document.getElementById(`otp-field-${Math.min(lastFilled + 1, OTP_LENGTH - 1)}`)?.focus();
    if (lastFilled === OTP_LENGTH - 1 && next.every((d) => d !== '')) {
      void verifyCode(next.join(''));
    }
  };

  const handleChange = (index: number, value: string) => {
    // A box can receive several characters at once from autofill; keep only the digits.
    const digits = value.replace(/\D/g, '');
    if (!digits) {
      if (value === '') {
        const next = [...otp];
        next[index] = '';
        setOtp(next);
        setOtpError('');
      }
      return;
    }
    // Typing into a filled box: the new digit is whichever character isn't the old one.
    const typed = digits.length === 2 && otp[index] && digits.includes(otp[index])
      ? digits.replace(otp[index], '')
      : digits;
    fillFrom(index, typed);
  };

  const handlePaste = (index: number, e: ReactClipboardEvent<HTMLInputElement>) => {
    // Emails often format codes as "123 456" or "123-456".
    const digits = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!digits) return;
    e.preventDefault();
    // A full code goes in from the first box wherever the cursor was.
    fillFrom(digits.length >= OTP_LENGTH ? 0 : index, digits);
  };

  const handleKeyDown = (index: number, e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      document.getElementById(`otp-field-${index - 1}`)?.focus();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className='space-y-5'
    >
      <div className='space-y-2 text-center'>
        <KeyRound className='mx-auto h-10 w-10 text-primary' />
        <h2 className='font-display text-xl font-bold'>{title ?? t('otp.verifyEmail')}</h2>
        <p className='text-sm text-muted-foreground'>
          {description ?? t('otp.sentTo', { email })}
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void verifyCode(otp.join(''));
        }}
        className='space-y-5'
      >
        <div className='flex justify-center gap-2'>
          {otp.map((digit, i) => (
            <motion.input
              key={i}
              id={`otp-field-${i}`}
              type='text'
              inputMode='numeric'
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              aria-label={t('otp.digit', { position: i + 1, total: OTP_LENGTH })}
              value={digit}
              onFocus={(e) => e.target.select()}
              onChange={(e) => handleChange(i, e.target.value)}
              onPaste={(e) => handlePaste(i, e)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              className='h-12 w-12 rounded-xl border border-input bg-background text-center text-xl font-bold text-foreground shadow-sm outline-none transition-all focus:border-primary focus:ring-2 focus:ring-ring'
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
            />
          ))}
        </div>
        {otpError && (
          <p className='text-center text-xs text-destructive'>
            {otpError}
            {mayBeExpired && onResend && (
              <>
                {' '}
                <button
                  type='button'
                  onClick={handleResend}
                  disabled={loading}
                  className='font-medium text-primary hover:underline'
                >
                  {t('otp.resendCode')}
                </button>
              </>
            )}
          </p>
        )}
        {mayBeExpired && onStartOver && (
          <p className='text-center text-xs text-muted-foreground'>
            {t('otp.signupExpired')}{' '}
            <button
              type='button'
              onClick={onStartOver}
              className='font-medium text-primary hover:underline'
            >
              {t('otp.startOver')}
            </button>
          </p>
        )}

        <div className='flex items-center justify-between text-sm'>
          <span className='text-muted-foreground'>
            {countdown > 0
              ? t('otp.expiresIn', { time: formatTime(countdown) })
              : t('otp.codeExpired')}
          </span>
          <button
            type='button'
            onClick={handleResend}
            disabled={!canResend || loading}
            className={`font-medium ${
              canResend
                ? 'text-primary hover:underline'
                : 'cursor-not-allowed text-muted-foreground/70 dark:text-muted-foreground/60'
            }`}
          >
            {t('otp.resendCode')}
          </button>
        </div>

        <Button
          type='submit'
          className='gradient-bg w-full text-primary-foreground'
          size='lg'
          disabled={loading || !canSubmit}
        >
          {loading ? (
            <motion.div
              className='h-5 w-5 rounded-full border-2 border-primary-foreground border-t-transparent'
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
            />
          ) : (
            t('auth.verifyCode')
          )}
        </Button>
      </form>

      {onBack && (
        <button
          type='button'
          onClick={onBack}
          className='flex w-full items-center justify-center gap-1 text-sm text-muted-foreground hover:text-foreground'
        >
          <ArrowLeft size={14} /> {t('otp.back')}
        </button>
      )}
    </motion.div>
  );
};

export default OtpVerify;
