'use client';

import { useT } from '@/i18n/I18nProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, EyeOff, LogIn, ShieldAlert, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';
import {
  getApiErrorCode,
  getApiErrorDetails,
  getApiErrorMessage,
} from '@/common/network/http-client';
import { useAuth } from '@/contexts/AuthContext';
import { useLogin } from '@/hooks/mutations/use-auth';
import TwoFactorLoginStep from '@/components/two-factor/TwoFactorLoginStep';
import {
  decodeJwt,
  isTwoFactorChallenge,
  onboarding,
  type SessionData,
  type TwoFactorChallenge,
} from '@/lib/api-client';
import { pathForOnboardingStep } from '@/lib/onboarding-route';
import servixLogo from '@/assets/servix-logo.png';
import ThemeToggle from '@/components/ThemeToggle';

const Login = () => {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  // In memory only, never persisted: the challenge token is a short-lived credential.
  const [challenge, setChallenge] = useState<TwoFactorChallenge | null>(null);
  // Set when the right password reaches a suspended account; holds the support address.
  const [suspendedSupportEmail, setSuspendedSupportEmail] = useState<string | null>(null);
  const router = useRouter();
  const { auth, isHydrated, setSession } = useAuth();
  const loginMutation = useLogin();
  const hasNavigatedRef = useRef(false);

  const routeAfterAuth = useCallback(
    async (options: {
      mustChangePassword?: boolean;
      isPinVerified: boolean;
      hasBusiness: boolean;
    }) => {
      if (hasNavigatedRef.current) return;
      hasNavigatedRef.current = true;
      setIsRedirecting(true);

      if (options.mustChangePassword) {
        router.replace('/complete-setup');
        return;
      }

      // An owner who verified their email but has no business holds an onboarding
      // session; the status endpoint says where they left off.
      if (!options.hasBusiness) {
        try {
          const status = await onboarding.status();
          router.replace(pathForOnboardingStep(status.nextStep));
        } catch {
          router.replace('/onboarding');
        }
        return;
      }

      router.replace(options.isPinVerified ? '/dashboard' : '/pin');
    },
    [router]
  );

  useEffect(() => {
    if (!isHydrated || !auth.isLoggedIn || hasNavigatedRef.current) return;
    void routeAfterAuth({
      mustChangePassword: auth.user?.mustChangePassword,
      isPinVerified: auth.isPinVerified,
      hasBusiness: Boolean(auth.user?.businessId),
    });
  }, [
    auth.isLoggedIn,
    auth.isPinVerified,
    auth.user?.mustChangePassword,
    auth.user?.businessId,
    isHydrated,
    routeAfterAuth,
  ]);

  useEffect(() => {
    if (!auth.isLoggedIn) {
      hasNavigatedRef.current = false;
      setIsRedirecting(false);
    }
  }, [auth.isLoggedIn]);

  const validate = () => {
    const errs: typeof fieldErrors = {};
    if (!email) errs.email = t('auth.emailRequired');
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errs.email = t('auth.emailInvalid');
    if (!password) errs.password = t('auth.passwordRequired');
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const completeSignIn = async (session: SessionData) => {
    setSession(session);
    const pinVerified = (() => {
      try {
        return decodeJwt(session.accessToken).pinVerified ?? false;
      } catch {
        return false;
      }
    })();
    await routeAfterAuth({
      mustChangePassword: session.user.mustChangePassword,
      isPinVerified: pinVerified,
      hasBusiness: Boolean(session.user.businessId),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSuspendedSupportEmail(null);

    try {
      const result = await loginMutation.mutateAsync({ email, password });
      if (isTwoFactorChallenge(result)) {
        setChallenge(result);
        return;
      }
      await completeSignIn(result);
    } catch (err) {
      setIsRedirecting(false);
      if (showIfSuspended(err)) return;
      toast.error(getApiErrorMessage(err));
    }
  };

  /** A suspended account gets a lasting notice with the support address, not a toast. */
  const showIfSuspended = (err: unknown): boolean => {
    if (getApiErrorCode(err) !== 'ACCOUNT_SUSPENDED') return false;
    const details = getApiErrorDetails<{ supportEmail?: unknown }>(err);
    setSuspendedSupportEmail(
      typeof details?.supportEmail === 'string' ? details.supportEmail : 'contact@servixos.com'
    );
    setChallenge(null);
    setPassword('');
    return true;
  };

  const handleTwoFactorCancel = useCallback((reason?: string) => {
    setChallenge(null);
    setPassword('');
    if (reason) toast.error(reason);
  }, []);

  const loading = loginMutation.isPending || isRedirecting;
  const canSubmit = email.trim().length > 0 && password.trim().length > 0;

  return (
    <div className='relative flex min-h-dvh items-center justify-center overflow-x-hidden overflow-y-auto bg-background px-3 py-2 sm:min-h-screen sm:px-4 sm:py-8'>
      <ThemeToggle />
      {/* Animated background orbs */}
      {[...Array(5)].map((_, i) => (
        <motion.div
          key={i}
          className='pointer-events-none absolute rounded-full opacity-20 blur-3xl'
          style={{
            width: `${200 + i * 80}px`,
            height: `${200 + i * 80}px`,
            background: i % 2 === 0 ? 'hsl(217, 91%, 60%)' : 'hsl(270, 70%, 60%)',
          }}
          animate={{
            x: [0, 60 * (i % 2 === 0 ? 1 : -1), 0],
            y: [0, 40 * (i % 2 === 0 ? -1 : 1), 0],
            scale: [1, 1.2, 1],
          }}
          transition={{ duration: 6 + i * 2, repeat: Infinity, ease: 'easeInOut' }}
          initial={{ x: (i - 2) * 150, y: (i - 2) * 100 }}
        />
      ))}

      {/* Sparkle particles */}
      {[...Array(12)].map((_, i) => (
        <motion.div
          key={`spark-${i}`}
          className='pointer-events-none absolute h-1 w-1 rounded-full bg-primary'
          animate={{
            y: [0, -300],
            x: [0, (i % 2 === 0 ? 1 : -1) * (20 + i * 10)],
            opacity: [0, 1, 0],
            scale: [0, 1.5, 0],
          }}
          transition={{
            duration: 3 + i * 0.3,
            repeat: Infinity,
            delay: i * 0.4,
            ease: 'easeOut',
          }}
          style={{
            left: `${10 + i * 7}%`,
            bottom: '0%',
          }}
        />
      ))}

      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
        className='relative z-10 w-full max-w-md'
      >
        <div className='max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl border border-border bg-card/80 p-3 shadow-lg backdrop-blur-xl sm:max-h-none sm:overflow-visible sm:p-8'>
          <motion.div
            className='mb-4 flex flex-col items-center gap-2.5 sm:mb-6 sm:gap-3'
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
          >
            <div className='relative'>
              <Image
                src={servixLogo}
                alt='Servix OS'
                width={56}
                height={56}
                className='h-12 w-12 sm:h-14 sm:w-14'
              />
              <motion.div
                className='absolute -end-1 -top-1'
                animate={{ rotate: [0, 20, -20, 0], scale: [1, 1.2, 1] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Sparkles className='h-4 w-4 text-accent sm:h-5 sm:w-5' />
              </motion.div>
            </div>
            <h1 className='font-display text-xl font-bold sm:text-2xl'>{t('auth.welcomeBack')}</h1>
            <p className='text-center text-xs text-muted-foreground sm:text-sm'>
              {t('auth.signInSubtitle')}
            </p>
          </motion.div>

          {suspendedSupportEmail && !challenge && (
            <div
              role='alert'
              className='mb-4 flex gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm'
            >
              <ShieldAlert className='mt-0.5 h-5 w-5 shrink-0 text-destructive' aria-hidden />
              <div className='space-y-1'>
                <p className='font-medium text-destructive'>{t('auth.suspendedTitle')}</p>
                <p className='text-muted-foreground'>{t('auth.suspendedBody')}</p>
                <a
                  href={`mailto:${suspendedSupportEmail}`}
                  className='inline-block font-medium text-primary underline-offset-4 hover:underline'
                >
                  {t('auth.suspendedContact', { email: suspendedSupportEmail })}
                </a>
              </div>
            </div>
          )}

          {challenge ? (
            <TwoFactorLoginStep
              challenge={challenge}
              onVerified={completeSignIn}
              onCancel={handleTwoFactorCancel}
              onError={showIfSuspended}
            />
          ) : (
            <form onSubmit={handleSubmit} className='space-y-4 sm:space-y-5'>
              <div className='space-y-2'>
                <Label htmlFor='email'>{t('auth.email')}</Label>
                <Input
                  id='email'
                  type='email'
                  placeholder='you@example.com'
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={fieldErrors.email ? 'border-destructive' : ''}
                  disabled={loading}
                />
                {fieldErrors.email && (
                  <p className='text-xs text-destructive'>{fieldErrors.email}</p>
                )}
              </div>

              <div className='space-y-2'>
                <Label htmlFor='password'>{t('auth.password')}</Label>
                <div className='relative'>
                  <Input
                    id='password'
                    type={showPassword ? 'text' : 'password'}
                    placeholder='••••••••'
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={fieldErrors.password ? 'border-destructive pe-10' : 'pe-10'}
                    disabled={loading}
                  />
                  <button
                    type='button'
                    onClick={() => setShowPassword(!showPassword)}
                    className='absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
                    disabled={loading}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className='text-xs text-destructive'>{fieldErrors.password}</p>
                )}
              </div>

              <div className='flex justify-end'>
                <Link
                  href='/forgot-password'
                  className={`text-xs text-primary hover:underline sm:text-sm ${
                    loading ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  {t('auth.forgotPassword')}
                </Link>
              </div>

              <motion.div whileTap={{ scale: 0.97 }}>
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
                    <>
                      <LogIn size={18} /> {t('auth.signIn')}
                    </>
                  )}
                </Button>
              </motion.div>

              <p className='mt-3 text-center text-xs text-muted-foreground sm:mt-4'>
                {t('auth.noAccount')}{' '}
                <Link
                  href='/signup'
                  className={`text-primary hover:underline font-medium ${
                    loading ? 'pointer-events-none opacity-60' : ''
                  }`}
                >
                  {t('auth.signUp')}
                </Link>
              </p>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
