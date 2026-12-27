'use client';

import type { TranslationKey } from '@/i18n/translate';
import { rich } from '@/i18n/rich';
import { useT } from '@/i18n/I18nProvider';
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
const STEP_LABEL_KEYS = [
  'twoFactor.stepGetReady',
  'twoFactor.stepConfirm',
  'twoFactor.stepScan',
  'twoFactor.stepVerify',
  'twoFactor.stepSave',
] as const satisfies readonly TranslationKey[];

const STEP_COPY: Record<Step, { title: TranslationKey; description: TranslationKey }> = {
  intro: { title: 'twoFactor.introTitle', description: 'twoFactor.introDescription' },
  password: { title: 'twoFactor.passwordTitle', description: 'twoFactor.passwordDescription' },
  scan: { title: 'twoFactor.scanTitle', description: 'twoFactor.scanDescription' },
  verify: { title: 'twoFactor.verifyTitle', description: 'twoFactor.verifyDescription' },
  codes: { title: 'twoFactor.codesTitle', description: 'twoFactor.codesDescription' },
};

const AUTHENTICATOR_APPS = ['Google Authenticator', 'Microsoft Authenticator', 'Authy', '1Password'];

interface SetupTwoFactorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SetupTwoFactorDialog = ({ open, onOpenChange }: SetupTwoFactorDialogProps) => {
  const t = useT();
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
      setPasswordError(t('twoFactor.enterPassword'));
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
      setCodeError(t('twoFactor.enterTotp'));
      return;
    }
    try {
      const { recoveryCodes: codes } = await enableMutation.mutateAsync(code);
      setRecoveryCodes(codes);
      setStep('codes');
      toast.success(t('twoFactor.enabled'));
    } catch (err) {
      const action = handleError(err);
      if (!action) return;
      if (action.kind === 'restartSetup') {
        restart(t('twoFactor.setupTimedOut'));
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
      toast.error(t('twoFactor.copyKeyFailed'));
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
        <SetupStepper
          steps={STEP_LABEL_KEYS.map((key) => t(key))}
          current={STEP_ORDER.indexOf(step)}
        />

        <DialogHeader>
          <DialogTitle>{t(copy.title)}</DialogTitle>
          <DialogDescription>{t(copy.description)}</DialogDescription>
        </DialogHeader>

        {step === 'intro' && (
          <div className='space-y-4'>
            <ul className='space-y-3'>
              <IntroItem icon={Smartphone} title={t('twoFactor.needPhone')}>
                {t('twoFactor.needPhoneBody', { apps: AUTHENTICATOR_APPS.join(', ') })}
              </IntroItem>
              <IntroItem icon={KeyRound} title={t('twoFactor.needPassword')}>
                {t('twoFactor.needPasswordBody')}
              </IntroItem>
              <IntroItem icon={ShieldCheck} title={t('twoFactor.needPlace')}>
                {t('twoFactor.needPlaceBody')}
              </IntroItem>
            </ul>
            <Hint>
              {t('twoFactor.afterThis')}
            </Hint>
            <Button className='w-full' onClick={() => setStep('password')}>
              {t('twoFactor.ready')} <ArrowRight size={14} />
            </Button>
          </div>
        )}

        {step === 'password' && (
          <form onSubmit={handlePasswordSubmit} className='space-y-4'>
            <div className='space-y-2'>
              <Label htmlFor='two-factor-setup-password'>{t('twoFactor.currentPassword')}</Label>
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
                <ArrowLeft size={14} /> {t('twoFactor.back')}
              </Button>
              <Button
                type='submit'
                className='flex-1'
                disabled={setupMutation.isPending || !password}
              >
                {setupMutation.isPending && <Loader2 size={14} className='animate-spin' />}
                {t('twoFactor.continue')}
              </Button>
            </div>
          </form>
        )}

        {step === 'scan' && setup && (
          <div className='space-y-4'>
            <ol className='space-y-2 text-sm'>
              <NumberedLine n={1}>{t('twoFactor.scan1')}</NumberedLine>
              <NumberedLine n={2}>
                {rich(t('twoFactor.scan2'), {
                  plus: <strong>+</strong>,
                  add: <strong>{t('twoFactor.addAccount')}</strong>,
                  scanQr: <strong>{t('twoFactor.scanQr')}</strong>,
                })}
              </NumberedLine>
              <NumberedLine n={3}>{t('twoFactor.scan3')}</NumberedLine>
            </ol>

            <div className='flex justify-center'>
              {/* eslint-disable-next-line @next/next/no-img-element -- data URL from the API */}
              <img
                src={setup.qrCodeDataUrl}
                alt={t('twoFactor.qrAlt')}
                width={176}
                height={176}
                className='h-44 w-44 rounded-lg bg-white p-2'
              />
            </div>

            <div className='space-y-1.5 rounded-lg border border-border bg-muted/30 p-3'>
              <p className='text-xs text-muted-foreground'>
                <ScanLine size={12} className='me-1 inline' />
                {rich(t('twoFactor.cantScan'), {
                  enterKey: <strong>{t('twoFactor.enterSetupKey')}</strong>,
                })}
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
                  aria-label={t('twoFactor.copySetupKey')}
                >
                  {keyCopied ? <Check size={14} /> : <Copy size={14} />}
                </Button>
              </div>
              <a
                href={setup.otpauthUrl}
                className='inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline sm:hidden'
              >
                <Smartphone size={12} /> {t('twoFactor.openOnPhone')}
              </a>
            </div>

            <Hint>
              {t('twoFactor.oldEntry')}
            </Hint>

            <Hint>
              {t('twoFactor.qrValid', { minutes: Math.round(setup.expiresIn / 60) })}
            </Hint>

            <Button className='w-full' onClick={() => setStep('verify')}>
              {t('twoFactor.addedIt')} <ArrowRight size={14} />
            </Button>
          </div>
        )}

        {step === 'verify' && (
          <form onSubmit={handleEnable} className='space-y-4'>
            <p className='text-sm text-muted-foreground'>
              {rich(t('twoFactor.verifyHelp'), { name: <strong>Servix OS</strong> })}
            </p>

            <div className='space-y-2'>
              <Label htmlFor='two-factor-setup-code'>{t('twoFactor.sixDigit')}</Label>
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
                {t('twoFactor.notWorking')}
              </Hint>
            )}

            <div className='flex gap-2'>
              <Button type='button' variant='outline' onClick={() => setStep('scan')}>
                <ArrowLeft size={14} /> {t('twoFactor.back')}
              </Button>
              <Button
                type='submit'
                className='flex-1'
                disabled={enableMutation.isPending || isLocked || !isCompleteCode(code, 'totp')}
              >
                {enableMutation.isPending && <Loader2 size={14} className='animate-spin' />}
                {t('twoFactor.verifyAndEnable')}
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
