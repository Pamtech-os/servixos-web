'use client';

import { useEffect, useState } from 'react';
import { KeyRound, Loader2, MailCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useForgotPin, useResetPin } from '@/hooks/mutations/use-auth';
import { useT } from '@/i18n/I18nProvider';

interface PinResetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `inApp` warns that every session ends afterwards. */
  mode: 'signin' | 'inApp';
  /** Called after the new PIN is saved; `signedOut` is true when the server ended every session. */
  onReset: (result: { signedOut: boolean; message: string }) => void;
}

const digitsOnly = (value: string, max: number) => value.replace(/\D/g, '').slice(0, max);

/** Two steps: email a reset code, then enter it with the new PIN. */
const PinResetDialog = ({ open, onOpenChange, mode, onReset }: PinResetDialogProps) => {
  const t = useT();
  const forgotPin = useForgotPin();
  const resetPin = useResetPin();
  const [codeSent, setCodeSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) return;
    setCodeSent(false);
    setOtp('');
    setPin('');
    setConfirmPin('');
    setError('');
  }, [open]);

  const sendCode = async () => {
    setError('');
    try {
      const message = await forgotPin.mutateAsync();
      setCodeSent(true);
      toast.success(message);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const submit = async () => {
    if (otp.length !== 6) return setError(t('pinReset.codeRequired'));
    if (pin.length !== 4) return setError(t('pinReset.pinFormat'));
    if (pin !== confirmPin) return setError(t('pinReset.mismatch'));
    setError('');
    try {
      const result = await resetPin.mutateAsync({ otp, pin, confirmPin });
      onReset(result);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const busy = forgotPin.isPending || resetPin.isPending;

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle className='flex items-center gap-2'>
            <KeyRound className='h-5 w-5 text-primary' />
            {t('pinReset.title')}
          </DialogTitle>
          <DialogDescription>
            {codeSent ? t('pinReset.enterCode') : t('pinReset.intro')}
          </DialogDescription>
        </DialogHeader>

        {mode === 'inApp' && (
          <p className='rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300'>
            {t('pinReset.signOutWarning')}
          </p>
        )}

        {codeSent && (
          <div className='space-y-3'>
            <div className='space-y-1.5'>
              <Label htmlFor='pin-reset-code'>{t('pinReset.code')}</Label>
              <Input
                id='pin-reset-code'
                inputMode='numeric'
                autoComplete='one-time-code'
                value={otp}
                onChange={(e) => setOtp(digitsOnly(e.target.value, 6))}
                placeholder='000000'
                autoFocus
              />
            </div>
            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='pin-reset-new'>{t('pinReset.newPin')}</Label>
                <Input
                  id='pin-reset-new'
                  type='password'
                  inputMode='numeric'
                  autoComplete='off'
                  value={pin}
                  onChange={(e) => setPin(digitsOnly(e.target.value, 4))}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='pin-reset-confirm'>{t('pinReset.confirmPin')}</Label>
                <Input
                  id='pin-reset-confirm'
                  type='password'
                  inputMode='numeric'
                  autoComplete='off'
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(digitsOnly(e.target.value, 4))}
                />
              </div>
            </div>
          </div>
        )}

        {error && <p className='text-sm font-medium text-destructive'>{error}</p>}

        <DialogFooter className='gap-2 sm:gap-0'>
          {codeSent ? (
            <>
              <Button variant='ghost' onClick={sendCode} disabled={busy}>
                {forgotPin.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
                {t('pinReset.resend')}
              </Button>
              <Button onClick={submit} disabled={busy}>
                {resetPin.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
                {t('pinReset.save')}
              </Button>
            </>
          ) : (
            <Button onClick={sendCode} disabled={busy} className='w-full sm:w-auto'>
              {forgotPin.isPending ? (
                <Loader2 size={14} className='me-2 animate-spin' />
              ) : (
                <MailCheck size={14} className='me-2' />
              )}
              {t('pinReset.sendCode')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PinResetDialog;
