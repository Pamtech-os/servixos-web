'use client';

import { useCallback, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Info,
  KeyRound,
  Loader2,
  ScanLine,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { toast } from '@/components/ui/sonner';
import TwoFactorCodeInput, { isCompleteCode } from './TwoFactorCodeInput';
import RecoveryCodesPanel from './RecoveryCodesPanel';
import SetupStepper from './SetupStepper';
import { useTwoFactorErrorHandler } from './use-two-factor-error-handler';
import { useEnableTwoFactor, useTwoFactorSetup } from '@/hooks/mutations/use-two-factor';
import type { TwoFactorSetup } from '@/lib/api-client';

type Step = 'intro' | 'password' | 'scan' | 'verify' | 'codes';

const STEP_ORDER: readonly Step[] = ['intro', 'password', 'scan', 'verify', 'codes'];
const STEP_LABELS = ['Get ready', 'Confirm', 'Scan', 'Verify', 'Save codes'] as const;

const STEP_COPY: Record<Step, { title: string; description: string }> = {
  intro: {
    title: 'Turn on two-factor authentication',
    description: 'Takes about 2 minutes. Here is what you need before you start.',
  },
  password: {
    title: 'Confirm it’s you',
    description: 'Enter the password you use to sign in to Servix OS.',
  },
  scan: {
    title: 'Add Servix OS to your authenticator app',
    description: 'Link your account to the app on your phone.',
  },
  verify: {
    title: 'Enter the code from your app',
    description: 'This proves the app is set up correctly.',
  },
  codes: {
    title: 'Save your recovery codes',
    description: 'Last step. Keep these somewhere safe.',
  },
};

const AUTHENTICATOR_APPS = ['Google Authenticator', 'Microsoft Authenticator', 'Authy', '1Password'];

interface SetupTwoFactorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SetupTwoFactorDialog = ({ open, onOpenChange }: SetupTwoFactorDialogProps) => {
  const [step, setStep] = useState<Step>('intro');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [keyCopied, setKeyCopied] = useState(false);
  const setupMutation = useTwoFactorSetup();
  const enableMutation = useEnableTwoFactor();

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const handleError = useTwoFactorErrorHandler(close);

  const restart = (message: string) => {
    setStep('password');
    setSetup(null);
    setCode('');
    setCodeError('');
    setPassword('');
    setPasswordError(message);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setPasswordError('Enter your current password');
      return;
    }
    try {
      const data = await setupMutation.mutateAsync(password);
      setSetup(data);
      setPassword('');
      setStep('scan');
    } catch (err) {
      const action = handleError(err);
      if (action) setPasswordError(action.message);
    }
  };

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCompleteCode(code, 'totp')) {
      setCodeError('Enter the 6-digit code from your authenticator app');
      return;
    }
    try {
      const { recoveryCodes: codes } = await enableMutation.mutateAsync(code);
      setRecoveryCodes(codes);
      setStep('codes');
      toast.success('Two-factor authentication is on');
    } catch (err) {
      const action = handleError(err);
      if (!action) return;
      if (action.kind === 'restartSetup') {
        restart('Your setup timed out after 10 minutes. Enter your password to get a new QR code.');
        return;
      }
      if (action.kind === 'locked') setIsLocked(true);
      setCode('');
      setCodeError(action.message);
    }
  };

  const handleCopyKey = async () => {
    if (!setup) return;
    try {
      await navigator.clipboard.writeText(setup.manualEntryKey.replace(/\s/g, ''));
      setKeyCopied(true);
      window.setTimeout(() => setKeyCopied(false), 2000);
    } catch {
      toast.error('Could not copy the key');
    }
  };

  // Recovery codes are shown once, so the dialog only closes through "Done".
  const isShowingCodes = step === 'codes';
  const copy = STEP_COPY[step];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || !isShowingCodes) onOpenChange(next);
      }}
    >
      <DialogContent
        className={
          isShowingCodes
            ? 'max-h-[90dvh] overflow-y-auto sm:max-w-lg [&>button:last-child]:hidden'
            : 'max-h-[90dvh] overflow-y-auto sm:max-w-lg'
        }
        onEscapeKeyDown={(e) => isShowingCodes && e.preventDefault()}
      >
        <SetupStepper steps={STEP_LABELS} current={STEP_ORDER.indexOf(step)} />

        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        {step === 'intro' && (
          <div className='space-y-4'>
            <ul className='space-y-3'>
              <IntroItem icon={Smartphone} title='Your phone with an authenticator app'>
                Any of these free apps work: {AUTHENTICATOR_APPS.join(', ')}. Don&apos;t have
                one? Install it from the App Store or Google Play first.
              </IntroItem>
              <IntroItem icon={KeyRound} title='Your Servix OS password'>
                We ask for it once to confirm it&apos;s really you.
              </IntroItem>
              <IntroItem icon={ShieldCheck} title='A safe place for 10 recovery codes'>
                A password manager, or a printed copy. They let you in if you lose your phone.
              </IntroItem>
            </ul>
            <Hint>
              After this, signing in takes one extra step: your password, then a 6-digit code
              from the app. Codes change every 30 seconds.
            </Hint>
            <Button className='w-full' onClick={() => setStep('password')}>
              I&apos;m ready <ArrowRight size={14} />
            </Button>
          </div>
        )}

        {step === 'password' && (
          <form onSubmit={handlePasswordSubmit} className='space-y-4'>
            <div className='space-y-2'>
              <Label htmlFor='two-factor-setup-password'>Current password</Label>
              <PasswordInput
                id='two-factor-setup-password'
                autoComplete='current-password'
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setPasswordError('');
                }}
                className={passwordError ? 'border-destructive' : ''}
                autoFocus
              />
              {passwordError && <p className='text-xs text-destructive'>{passwordError}</p>}
            </div>
            <div className='flex gap-2'>
              <Button type='button' variant='outline' onClick={() => setStep('intro')}>
                <ArrowLeft size={14} /> Back
              </Button>
              <Button
                type='submit'
                className='flex-1'
                disabled={setupMutation.isPending || !password}
              >
                {setupMutation.isPending && <Loader2 size={14} className='animate-spin' />}
                Continue
              </Button>
            </div>
          </form>
        )}

        {step === 'scan' && setup && (
          <div className='space-y-4'>
            <ol className='space-y-2 text-sm'>
              <NumberedLine n={1}>Open your authenticator app on your phone.</NumberedLine>
              <NumberedLine n={2}>
                Tap <strong>+</strong> or <strong>Add account</strong>, then choose{' '}
                <strong>Scan a QR code</strong>.
              </NumberedLine>
              <NumberedLine n={3}>Point your camera at the code below.</NumberedLine>
            </ol>

            <div className='flex justify-center'>
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL from the API */}
              <img
                src={setup.qrCodeDataUrl}
                alt='QR code for your authenticator app'
                width={176}
                height={176}
                className='h-44 w-44 rounded-lg bg-white p-2'
              />
            </div>

            <div className='space-y-1.5 rounded-lg border border-border bg-muted/30 p-3'>
              <p className='text-xs text-muted-foreground'>
                <ScanLine size={12} className='me-1 inline' />
                Can&apos;t scan? In your app choose <strong>Enter a setup key</strong>, use
                &ldquo;Servix OS&rdquo; as the account name, and paste this key:
              </p>
              <div className='flex items-center gap-2'>
                <code className='flex-1 break-all rounded-md border border-border bg-background px-3 py-2 font-mono text-xs'>
                  {setup.manualEntryKey}
                </code>
                <Button
                  type='button'
                  variant='outline'
                  size='icon'
                  onClick={() => void handleCopyKey()}
                  aria-label='Copy setup key'
                >
                  {keyCopied ? <Check size={14} /> : <Copy size={14} />}
                </Button>
              </div>
              <a
                href={setup.otpauthUrl}
                className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline sm:hidden'
              >
                <Smartphone size={12} /> On this phone? Open in authenticator app
              </a>
            </div>

            <Hint>
              Already have a Servix OS entry in your app from before? Delete it once you&apos;ve
              added this one. The old entry stopped working when two-factor authentication was
              turned off.
            </Hint>

            <Hint>
              This QR code is valid for {Math.round(setup.expiresIn / 60)} minutes. If it runs
              out, you&apos;ll just enter your password again.
            </Hint>

            <Button className='w-full' onClick={() => setStep('verify')}>
              I&apos;ve added it <ArrowRight size={14} />
            </Button>
          </div>
        )}

        {step === 'verify' && (
          <form onSubmit={handleEnable} className='space-y-4'>
            <p className='text-sm text-muted-foreground'>
              Your app now shows a 6-digit code next to <strong>Servix OS</strong>. Type it below
              before it changes.
            </p>

            <div className='space-y-2'>
              <Label htmlFor='two-factor-setup-code'>6-digit code</Label>
              <TwoFactorCodeInput
                id='two-factor-setup-code'
                mode='totp'
                value={code}
                onChange={(v) => {
                  setCode(v);
                  if (!isLocked) setCodeError('');
                }}
                error={codeError}
                disabled={enableMutation.isPending || isLocked}
                autoFocus
              />
            </div>

            {codeError && !isLocked && (
              <Hint>
                Code not working? Wait for the next one to appear (every 30 seconds) and make
                sure your phone&apos;s time is set automatically.
              </Hint>
            )}

            <div className='flex gap-2'>
              <Button type='button' variant='outline' onClick={() => setStep('scan')}>
                <ArrowLeft size={14} /> Back
              </Button>
              <Button
                type='submit'
                className='flex-1'
                disabled={enableMutation.isPending || isLocked || !isCompleteCode(code, 'totp')}
              >
                {enableMutation.isPending && <Loader2 size={14} className='animate-spin' />}
                Verify and turn on
              </Button>
            </div>
          </form>
        )}

        {step === 'codes' && <RecoveryCodesPanel codes={recoveryCodes} onDone={close} />}
      </DialogContent>
    </Dialog>
  );
};

const IntroItem = ({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Smartphone;
  title: string;
  children: React.ReactNode;
}) => (
  <li className='flex gap-3'>
    <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
      <Icon size={16} />
    </span>
    <div className='space-y-0.5'>
      <p className='text-sm font-medium'>{title}</p>
      <p className='text-xs text-muted-foreground'>{children}</p>
    </div>
  </li>
);

const NumberedLine = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <li className='flex gap-2.5'>
    <span className='flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary'>
      {n}
    </span>
    <span className='text-muted-foreground'>{children}</span>
  </li>
);

const Hint = ({ children }: { children: React.ReactNode }) => (
  <p className='flex gap-2 rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground'>
    <Info size={14} className='mt-px shrink-0' />
    <span>{children}</span>
  </p>
);

export default SetupTwoFactorDialog;
