'use client';

import { useI18n, type useT } from '@/i18n/I18nProvider';
import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Eye,
  EyeOff,
  Sparkles,
  ArrowRight,
  Check,
  Loader2,
  User,
  Mail,
  Phone,
  Lock,
  ShieldCheck,
  Delete,
  Globe2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useCreateAccount, useSetPin } from '@/hooks/mutations/use-onboarding';
import { useSignupCountries } from '@/hooks/queries/use-countries';
import { onboarding } from '@/lib/api-client';
import { pathForOnboardingStep, pendingPin } from '@/lib/onboarding-route';
import { isValidPersonName, sanitizePersonName } from '@/lib/person-name';
import { normalizeReferralCode, referralCodeStore } from '@/lib/referral-code-store';
import { HttpError, getApiErrorMessage } from '@/common/network/http-client';
import servixLogo from '@/assets/servix-logo.png';
import ThemeToggle from '@/components/ThemeToggle';
import OtpVerify from '@/components/OtpVerify';
import SuggestPasswordButton from '@/components/SuggestPasswordButton';
import PhoneInput, {
  emptyPhone,
  getDefaultCountry,
  phoneError as getPhoneError,
  toFlag,
} from '@/components/PhoneInput';
import type { CountryCode, PhoneValue } from '@/components/PhoneInput';

// ─── Constants ────────────────────────────────────────────────────────────────

const ONBOARDING_KEY = 'servixos-onboarding';

// The whole journey, so users see where account creation sits.
const PHASES = ['signup.phaseAccount', 'signup.phaseSetup', 'signup.phaseTrial'] as const;

type SignupStage = 'form' | 'verifyEmail' | 'pin' | 'resuming';

// ─── Persistence helpers ──────────────────────────────────────────────────────

// Only needed before email verification; after that the session + status endpoint resume.
interface SavedProgress {
  email: string;
  firstName: string;
  lastName: string;
  /** Epoch ms; absent on progress saved before expiry was tracked. */
  savedAt?: number;
}

// The API drops a signup that isn't verified within this window.
const UNVERIFIED_SIGNUP_TTL_MS = 24 * 60 * 60 * 1000;

interface RegistrationForm {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

type RegField = keyof RegistrationForm | 'phone';
type RegErrors = Partial<Record<RegField, string>>;

const ALL_REG_FIELDS: readonly RegField[] = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'password',
  'confirmPassword',
];

const getRegistrationErrors = (
  reg: RegistrationForm,
  phone: PhoneValue,
  t: ReturnType<typeof useT>
): RegErrors => {
  const errs: RegErrors = {};
  if (!reg.firstName.trim()) errs.firstName = t('signup.firstNameRequired');
  else if (!isValidPersonName(reg.firstName)) errs.firstName = t('signup.firstNameChars');
  if (!reg.lastName.trim()) errs.lastName = t('signup.lastNameRequired');
  else if (!isValidPersonName(reg.lastName)) errs.lastName = t('signup.lastNameChars');
  if (!reg.email.trim()) errs.email = t('auth.emailRequired');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reg.email.trim())) errs.email = t('auth.emailInvalid');
  const phoneErr = getPhoneError(phone, t);
  if (phoneErr) errs.phone = phoneErr;
  if (!reg.password) errs.password = t('auth.passwordRequired');
  else if (reg.password.length < 10) errs.password = t('auth.minLength');
  else if (!/[A-Z]/.test(reg.password)) errs.password = t('auth.needsUppercase');
  else if (!/\d/.test(reg.password)) errs.password = t('auth.needsNumber');
  if (!reg.confirmPassword) errs.confirmPassword = t('auth.confirmRequired');
  else if (reg.password !== reg.confirmPassword) errs.confirmPassword = t('auth.mismatch');
  return errs;
};

const saveProgress = (data: SavedProgress) => {
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(data));
  } catch {}
};

const readProgress = (): SavedProgress | null => {
  try {
    return JSON.parse(localStorage.getItem(ONBOARDING_KEY) ?? 'null') as SavedProgress | null;
  } catch {
    return null;
  }
};

const clearProgress = () => {
  try {
    localStorage.removeItem(ONBOARDING_KEY);
  } catch {}
};

const shuffleArray = (arr: number[]) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ─── Component ────────────────────────────────────────────────────────────────

const Signup = () => {
  const { t, language } = useI18n();
  const countryNames = useMemo(
    () => new Intl.DisplayNames([language], { type: 'region' }),
    [language]
  );
  const router = useRouter();
  const { setSession, auth: authState, isHydrated } = useAuth();
  const [stage, setStage] = useState<SignupStage>('resuming');

  const createAccountMutation = useCreateAccount();
  const setPinMutation = useSetPin();

  // Registration
  const [reg, setReg] = useState<RegistrationForm>({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const countriesQuery = useSignupCountries();
  // The server's list, re-sorted by the name in the app language. O(n log n) over ~40 items.
  const signupCountries = useMemo(
    () =>
      (countriesQuery.data ?? [])
        .map((c) => ({ code: c.code as CountryCode, name: countryNames.of(c.code) ?? c.name }))
        .sort((a, b) => a.name.localeCompare(b.name, language)),
    [countriesQuery.data, countryNames, language]
  );
  const signupCodes = useMemo(() => signupCountries.map((c) => c.code), [signupCountries]);
  // Hash set: O(1) membership checks for the selected and detected country.
  const signupCodeSet = useMemo(() => new Set<string>(signupCodes), [signupCodes]);
  const countryInitialised = useRef(false);
  const [country, setCountry] = useState<CountryCode>('US');
  const [phone, setPhone] = useState<PhoneValue>(() => emptyPhone('US'));
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  // Transient notices about input we just rewrote (e.g. stripped characters); they win over live errors.
  const [inputNotices, setInputNotices] = useState<RegErrors>({});
  const [touched, setTouched] = useState<Partial<Record<RegField, boolean>>>({});

  // PIN
  const [pin, setPin] = useState<string[]>([]);
  const [confirmPin, setConfirmPin] = useState<string[]>([]);
  const [pinPhase, setPinPhase] = useState<'create' | 'confirm'>('create');
  const [pinError, setPinError] = useState('');
  const [shuffledNumbers] = useState(() => shuffleArray([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));

  const gridNumbers = useMemo(() => {
    const top9 = shuffledNumbers.filter((n) => n !== 0);
    return [top9.slice(0, 3), top9.slice(3, 6), top9.slice(6, 9)];
  }, [shuffledNumbers]);

  const pinLoading = setPinMutation.isPending;
  const currentPin = pinPhase === 'create' ? pin : confirmPin;
  const liveRegErrors = useMemo(() => getRegistrationErrors(reg, phone, t), [reg, phone, t]);
  const canSubmitRegistration = Object.keys(liveRegErrors).length === 0;
  const regError = (field: RegField) =>
    inputNotices[field] ?? (touched[field] ? liveRegErrors[field] : undefined);
  const touch = (field: RegField) =>
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));

  // ─── Resume ─────────────────────────────────────────────────────────────────

  // Share links look like /signup?ref=CODE; keep the code until the business is created.
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref) referralCodeStore.setPending(normalizeReferralCode(ref));
  }, []);

  useEffect(() => {
    if (!signupCodes.length || countryInitialised.current) return;
    countryInitialised.current = true;
    const detected = getDefaultCountry();
    const initial = signupCodeSet.has(detected)
      ? detected
      : signupCodeSet.has('US')
        ? 'US'
        : signupCodes[0];
    setCountry(initial);
    setPhone((p) => ({ ...p, country: initial }));
  }, [signupCodes, signupCodeSet]);

  // Runs once auth has hydrated: a signed-in owner resumes from the status endpoint,
  // anyone else from the locally saved pre-verification progress.
  useEffect(() => {
    if (!isHydrated || stage !== 'resuming') return;

    if (authState.isLoggedIn && authState.user?.businessId) {
      router.replace('/dashboard');
      return;
    }

    if (authState.isLoggedIn) {
      onboarding
        .status()
        .then((status) => {
          if (status.nextStep === 'set_pin') {
            setStage('pin');
            toast.info(t('signup.welcomeBack'), { description: t('signup.continuePin') });
          } else {
            router.replace(pathForOnboardingStep(status.nextStep));
          }
        })
        .catch(() => setStage('form'));
      return;
    }

    const saved = readProgress();
    if (saved?.email && saved.savedAt && Date.now() - saved.savedAt > UNVERIFIED_SIGNUP_TTL_MS) {
      clearProgress();
      setReg((r) => ({
        ...r,
        email: saved.email,
        firstName: saved.firstName ?? '',
        lastName: saved.lastName ?? '',
      }));
      setStage('form');
      toast.info(t('signup.expired'), {
        description: t('signup.expiredBody'),
      });
      return;
    }
    if (saved?.email) {
      setReg((r) => ({
        ...r,
        email: saved.email,
        firstName: saved.firstName ?? '',
        lastName: saved.lastName ?? '',
      }));
      setStage('verifyEmail');
      toast.info(t('signup.welcomeBack'), { description: t('signup.verifyToContinue') });
      return;
    }

    setStage('form');
  }, [isHydrated, stage, authState.isLoggedIn, authState.user?.businessId, router, t]);

  // ─── PIN ────────────────────────────────────────────────────────────────────

  const addDigit = useCallback(
    (digit: number) => {
      const setter = pinPhase === 'create' ? setPin : setConfirmPin;
      setter((prev) => {
        if (prev.length >= 4) return prev;
        setPinError('');
        return [...prev, digit.toString()];
      });
    },
    [pinPhase]
  );

  const removeDigit = useCallback(() => {
    const setter = pinPhase === 'create' ? setPin : setConfirmPin;
    setter((prev) => prev.slice(0, -1));
    setPinError('');
  }, [pinPhase]);

  useEffect(() => {
    if (stage !== 'pin') return;
    const handler = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) addDigit(parseInt(e.key));
      else if (e.key === 'Backspace') removeDigit();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [stage, addDigit, removeDigit]);

  const resetPin = () => {
    setPin([]);
    setConfirmPin([]);
    setPinPhase('create');
  };

  // Auto-advance / submit PIN phases.
  // Every setTimeout returns a cleanup so React StrictMode's double-invocation
  // (and any other re-run) cancels the pending timer before scheduling a new one.
  useEffect(() => {
    if (pinLoading) return;

    if (pinPhase === 'create' && pin.length === 4) {
      const timer = setTimeout(() => setPinPhase('confirm'), 400);
      return () => clearTimeout(timer);
    }

    if (pinPhase === 'confirm' && confirmPin.length === 4) {
      if (pin.join('') !== confirmPin.join('')) {
        const timer = setTimeout(() => {
          setPinError(t('signup.pinMismatch'));
          resetPin();
        }, 400);
        return () => clearTimeout(timer);
      }

      const pinValue = pin.join('');
      const timer = setTimeout(async () => {
        try {
          await setPinMutation.mutateAsync({ pin: pinValue, confirmPin: pinValue });
          // Held in memory so the session can be PIN-verified once the business is approved.
          pendingPin.set(pinValue);
          clearProgress();
          resetPin();
          toast.success(t('signup.pinCreated'), { description: t('signup.pinCreatedBody') });
          router.push('/onboarding');
        } catch (err) {
          resetPin();
          if (err instanceof HttpError && err.status === 409) {
            // A business already exists for this account.
            router.replace('/dashboard');
            return;
          }
          setPinError(getApiErrorMessage(err));
        }
      }, 400);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pin, confirmPin, pinPhase, pinLoading]);

  // ─── Registration ───────────────────────────────────────────────────────────

  // Strips digits/symbols as they're typed or pasted and explains why, instead of silently dropping them.
  const handleNameChange = (field: 'firstName' | 'lastName', raw: string) => {
    const clean = sanitizePersonName(raw);
    setReg((p) => ({ ...p, [field]: clean }));
    setInputNotices((prev) => {
      const { [field]: _removed, ...rest } = prev;
      return clean === raw
        ? rest
        : {
            ...rest,
            [field]: t(field === 'firstName' ? 'signup.firstNameChars' : 'signup.lastNameChars'),
          };
    });
  };

  const handleCountryChange = (value: string) => {
    if (!signupCodeSet.has(value)) return;
    const code = value as CountryCode;
    setCountry(code);
    // Follow the business country until the user has started typing a number.
    if (!phone.nationalNumber) setPhone(emptyPhone(code));
  };

  const handleRegistrationNext = async () => {
    if (!canSubmitRegistration) {
      setTouched(Object.fromEntries(ALL_REG_FIELDS.map((f) => [f, true])));
      return;
    }
    if (!signupCodeSet.has(country)) {
      toast.error(t('signup.countriesFailed'));
      return;
    }

    try {
      await createAccountMutation.mutateAsync({
        firstName: reg.firstName.trim(),
        lastName: reg.lastName.trim(),
        email: reg.email.trim(),
        country,
        phone: phone.e164,
        password: reg.password,
        confirmPassword: reg.confirmPassword,
      });
      toast.success(t('signup.checkEmail'));
      saveProgress({
        email: reg.email.trim(),
        firstName: reg.firstName,
        lastName: reg.lastName,
        savedAt: Date.now(),
      });
      setStage('verifyEmail');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleEmailVerified = () => {
    toast.success(t('signup.emailVerified'), { description: t('signup.setUpPin') });
    setStage('pin');
  };

  // ─── Render helpers ─────────────────────────────────────────────────────────

  const renderRegistrationForm = () => (
    <motion.div
      key='form'
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -40 }}
      className='space-y-4 sm:space-y-5'
    >
      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor='firstName' className='flex items-center gap-1.5 text-xs'>
            <User size={12} /> {t('signup.firstName')}
          </Label>
          <Input
            id='firstName'
            placeholder={t('signup.firstNamePlaceholder')}
            value={reg.firstName}
            onChange={(e) => handleNameChange('firstName', e.target.value)}
            autoComplete='given-name'
            onBlur={() => touch('firstName')}
            aria-invalid={Boolean(regError('firstName'))}
            className={regError('firstName') ? 'border-destructive' : ''}
          />
          {regError('firstName') && (
            <p className='text-[10px] text-destructive'>{regError('firstName')}</p>
          )}
        </div>
        <div className='space-y-1.5'>
          <Label htmlFor='lastName' className='flex items-center gap-1.5 text-xs'>
            <User size={12} /> {t('signup.lastName')}
          </Label>
          <Input
            id='lastName'
            placeholder={t('signup.lastNamePlaceholder')}
            value={reg.lastName}
            onChange={(e) => handleNameChange('lastName', e.target.value)}
            autoComplete='family-name'
            onBlur={() => touch('lastName')}
            aria-invalid={Boolean(regError('lastName'))}
            className={regError('lastName') ? 'border-destructive' : ''}
          />
          {regError('lastName') && (
            <p className='text-[10px] text-destructive'>{regError('lastName')}</p>
          )}
        </div>
      </div>

      <div className='space-y-1.5'>
        <Label htmlFor='email' className='flex items-center gap-1.5 text-xs'>
          <Mail size={12} /> {t('auth.email')}
        </Label>
        <Input
          id='email'
          type='email'
          placeholder='you@example.com'
          value={reg.email}
          onChange={(e) => setReg((p) => ({ ...p, email: e.target.value }))}
          onBlur={() => touch('email')}
          aria-invalid={Boolean(regError('email'))}
          className={regError('email') ? 'border-destructive' : ''}
        />
        {regError('email') && <p className='text-[10px] text-destructive'>{regError('email')}</p>}
      </div>

      <div className='space-y-1.5'>
        <Label htmlFor='country' className='flex items-center gap-1.5 text-xs'>
          <Globe2 size={12} /> {t('signup.country')}
        </Label>
        <Select
          value={signupCodeSet.has(country) ? country : undefined}
          onValueChange={handleCountryChange}
          disabled={!signupCountries.length}
        >
          <SelectTrigger id='country'>
            <SelectValue
              placeholder={
                countriesQuery.isError ? t('signup.countriesFailed') : t('signup.countriesLoading')
              }
            />
          </SelectTrigger>
          <SelectContent>
            {signupCountries.map(({ code, name }) => (
              <SelectItem key={code} value={code}>
                <span className='me-2'>{toFlag(code)}</span>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {countriesQuery.isError && (
          <button
            type='button'
            className='text-[10px] font-medium text-primary underline-offset-2 hover:underline'
            onClick={() => void countriesQuery.refetch()}
          >
            {t('signup.countriesRetry')}
          </button>
        )}
      </div>

      <div className='space-y-1.5'>
        <Label className='flex items-center gap-1.5 text-xs'>
          <Phone size={12} /> {t('signup.phone')}
        </Label>
        {/* PhoneInput has no onBlur; focusout bubbles, so leaving the whole widget marks it touched. */}
        <div
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) touch('phone');
          }}
        >
          <PhoneInput
            id='phone'
            value={phone}
            allowedCountries={signupCodes}
            onChange={setPhone}
            error={regError('phone')}
          />
        </div>
      </div>

      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor='password' className='flex items-center gap-1.5 text-xs'>
            <Lock size={12} /> {t('auth.password')}
          </Label>
          <div className='relative'>
            <Input
              id='password'
              type={showPassword ? 'text' : 'password'}
              placeholder='••••••••'
              value={reg.password}
              onChange={(e) => {
                setReg((p) => ({ ...p, password: e.target.value }));
                touch('password');
              }}
              aria-invalid={Boolean(regError('password'))}
              className={regError('password') ? 'border-destructive pe-9' : 'pe-9'}
            />
            <button
              type='button'
              onClick={() => setShowPassword(!showPassword)}
              className='absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
            >
              {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {regError('password') && (
            <p className='text-[10px] text-destructive'>{regError('password')}</p>
          )}
        </div>
        <div className='space-y-1.5'>
          <Label htmlFor='confirmPw' className='flex items-center gap-1.5 text-xs'>
            <Lock size={12} /> {t('auth.confirmPassword')}
          </Label>
          <div className='relative'>
            <Input
              id='confirmPw'
              type={showConfirm ? 'text' : 'password'}
              placeholder='••••••••'
              value={reg.confirmPassword}
              onChange={(e) => {
                setReg((p) => ({ ...p, confirmPassword: e.target.value }));
                touch('confirmPassword');
              }}
              aria-invalid={Boolean(regError('confirmPassword'))}
              className={regError('confirmPassword') ? 'border-destructive pe-9' : 'pe-9'}
            />
            <button
              type='button'
              onClick={() => setShowConfirm(!showConfirm)}
              className='absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground'
            >
              {showConfirm ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {regError('confirmPassword') && (
            <p className='text-[10px] text-destructive'>{regError('confirmPassword')}</p>
          )}
        </div>
      </div>
      <SuggestPasswordButton
        className='-mt-1'
        onSuggest={(password) => {
          setReg((p) => ({ ...p, password, confirmPassword: password }));
          touch('password');
          touch('confirmPassword');
          setShowPassword(true);
          setShowConfirm(true);
        }}
      />

      <motion.div whileTap={{ scale: 0.97 }}>
        <Button
          onClick={handleRegistrationNext}
          className='gradient-bg w-full text-primary-foreground'
          size='lg'
          disabled={createAccountMutation.isPending || !canSubmitRegistration}
        >
          {createAccountMutation.isPending ? (
            <Loader2 className='h-5 w-5 animate-spin' />
          ) : (
            <>
              <ArrowRight size={18} /> {t('signup.continue')}
            </>
          )}
        </Button>
      </motion.div>

      <p className='text-center text-xs text-muted-foreground'>
        {t('signup.haveAccount')}{' '}
        <Link href='/login' className='text-primary hover:underline font-medium'>
          {t('signup.signIn')}
        </Link>
      </p>
    </motion.div>
  );

  const renderEmailVerify = () => (
    <OtpVerify
      key='verify'
      email={reg.email}
      onVerify={async (otp) => {
        // Verifying signs the user in with an onboarding session (cookies set on web).
        const session = await onboarding.verifyEmail({ email: reg.email, otp });
        setSession(session);
        clearProgress();
      }}
      onVerified={handleEmailVerified}
      onResend={async () => {
        await onboarding.resendOtp(reg.email);
        toast.success(t('signup.newCodeSent'), { description: t('signup.checkInbox') });
      }}
      onBack={() => {
        clearProgress();
        setStage('form');
      }}
      onStartOver={() => {
        // The expired signup's details are gone server-side; keep what's typed, minus passwords.
        clearProgress();
        setReg((r) => ({ ...r, password: '', confirmPassword: '' }));
        setStage('form');
        toast.info(t('signup.startAgain'), { description: t('signup.startAgainBody') });
      }}
      title={t('otp.verifyEmail')}
    />
  );

  const keyClass =
    'flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-background text-lg font-bold text-foreground shadow-sm transition-all hover:bg-muted hover:border-primary/50 active:bg-primary/10 disabled:opacity-40';

  const renderPinEntry = () => (
    <motion.div
      key='pin'
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className='space-y-6'
    >
      <div className='text-center space-y-2'>
        <ShieldCheck className='h-10 w-10 text-primary mx-auto' />
        <h2 className='text-xl font-bold font-display'>
          {pinPhase === 'create' ? t('signup.createPin') : t('signup.confirmPin')}
        </h2>
        <p className='text-sm text-muted-foreground'>
          {pinPhase === 'create' ? t('signup.createPinHelp') : t('signup.confirmPinHelp')}
        </p>
      </div>

      <div className='flex justify-center gap-4'>
        {[0, 1, 2, 3].map((i) => (
          <motion.div
            key={i}
            className={`h-4 w-4 rounded-full border-2 transition-all ${
              currentPin.length > i
                ? 'border-primary bg-primary scale-110'
                : 'border-muted-foreground/30'
            }`}
            animate={currentPin.length > i ? { scale: [1, 1.3, 1] } : {}}
            transition={{ duration: 0.2 }}
          />
        ))}
      </div>

      {pinError && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className='text-center text-sm font-semibold text-orange-500'
        >
          {pinError}
        </motion.p>
      )}

      {pinLoading && (
        <div className='flex justify-center'>
          <Loader2 className='h-6 w-6 animate-spin text-primary' />
        </div>
      )}

      <div className='space-y-2'>
        {gridNumbers.map((row, rowIdx) => (
          <div key={rowIdx} className='flex justify-center gap-2'>
            {row.map((num) => (
              <motion.button
                key={num}
                type='button'
                whileTap={{ scale: 0.9 }}
                whileHover={{ scale: 1.05 }}
                onClick={() => addDigit(num)}
                disabled={currentPin.length >= 4 || pinLoading}
                className={keyClass}
              >
                {num}
              </motion.button>
            ))}
          </div>
        ))}
        <div className='flex justify-center gap-2'>
          <div className='h-14 w-14' />
          <motion.button
            type='button'
            whileTap={{ scale: 0.9 }}
            whileHover={{ scale: 1.05 }}
            onClick={() => addDigit(0)}
            disabled={currentPin.length >= 4 || pinLoading}
            className={keyClass}
          >
            0
          </motion.button>
          <motion.button
            type='button'
            whileTap={{ scale: 0.9 }}
            whileHover={{ scale: 1.05 }}
            onClick={removeDigit}
            disabled={currentPin.length === 0 || pinLoading}
            className='flex h-14 w-14 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground shadow-sm transition-all hover:bg-destructive/10 hover:text-destructive disabled:opacity-40'
          >
            <Delete size={20} />
          </motion.button>
        </div>
      </div>
    </motion.div>
  );

  // ─── Layout ──────────────────────────────────────────────────────────────────

  return (
    <div className='relative flex min-h-dvh items-center justify-center overflow-x-hidden overflow-y-auto bg-background px-3 py-2 sm:min-h-screen sm:px-4 sm:py-8'>
      <ThemeToggle />

      {[...Array(6)].map((_, i) => (
        <motion.div
          key={i}
          className='pointer-events-none absolute rounded-full opacity-15 blur-3xl'
          style={{
            width: `${180 + i * 60}px`,
            height: `${180 + i * 60}px`,
            background:
              i % 3 === 0
                ? 'hsl(217, 91%, 60%)'
                : i % 3 === 1
                  ? 'hsl(270, 70%, 60%)'
                  : 'hsl(174, 72%, 50%)',
          }}
          animate={{
            x: [0, 50 * (i % 2 === 0 ? 1 : -1), 0],
            y: [0, 30 * (i % 2 === 0 ? -1 : 1), 0],
            scale: [1, 1.15, 1],
          }}
          transition={{ duration: 6 + i * 1.5, repeat: Infinity, ease: 'easeInOut' }}
          initial={{ x: (i - 2.5) * 150, y: (i - 2.5) * 80 }}
        />
      ))}

      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6 }}
        className='relative z-10 w-full max-w-lg'
      >
        <div className='mb-4 flex items-center justify-center gap-1.5 sm:mb-6 sm:gap-2'>
          {PHASES.map((label, i) => (
            <div key={label} className='flex items-center gap-1.5 sm:gap-2'>
              <div className='flex items-center gap-1.5'>
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold sm:h-8 sm:w-8 sm:text-xs ${
                    i === 0
                      ? 'bg-primary text-primary-foreground shadow-lg'
                      : 'bg-muted text-muted-foreground'
                  }`}
                >
                  {i + 1}
                </div>
                <span
                  className={`hidden text-xs sm:inline ${
                    i === 0 ? 'font-medium text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {t(label)}
                </span>
              </div>
              {i < PHASES.length - 1 && <div className='h-0.5 w-5 rounded bg-border sm:w-8' />}
            </div>
          ))}
        </div>

        <div className='max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-2xl border border-border bg-card/80 p-3 shadow-lg backdrop-blur-xl sm:max-h-[82dvh] sm:p-6'>
          <motion.div
            className='mb-5 flex flex-col items-center gap-2'
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
          >
            <div className='relative'>
              <Image src={servixLogo} alt='Servix OS' width={48} height={48} className='h-12 w-12' />
              <motion.div
                className='absolute -end-1 -top-1'
                animate={{ rotate: [0, 15, -15, 0] }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <Sparkles className='h-4 w-4 text-accent' />
              </motion.div>
            </div>
            {stage === 'form' && (
              <>
                <h1 className='font-display text-xl font-bold'>{t('signup.title')}</h1>
                <p className='text-xs text-muted-foreground text-center'>
                  {t('signup.subtitle')}
                </p>
              </>
            )}
          </motion.div>

          <AnimatePresence mode='wait'>
            {stage === 'resuming' ? (
              <div key='resuming' className='flex justify-center py-10'>
                <Loader2 className='h-6 w-6 animate-spin text-primary' />
              </div>
            ) : stage === 'pin' ? (
              renderPinEntry()
            ) : stage === 'verifyEmail' ? (
              renderEmailVerify()
            ) : (
              renderRegistrationForm()
            )}
          </AnimatePresence>
        </div>

        {stage === 'pin' && (
          <p className='mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground'>
            <Check className='h-3.5 w-3.5 text-emerald-500' /> {t('signup.emailVerifiedBadge')}
          </p>
        )}
      </motion.div>
    </div>
  );
};

export default Signup;
