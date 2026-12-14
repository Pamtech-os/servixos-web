'use client';

import { useCallback, useState } from 'react';
import { Loader2 } from 'lucide-react';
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
import CodeField from './CodeField';
import { isCompleteCode, type TwoFactorCodeMode } from './TwoFactorCodeInput';
import { useTwoFactorErrorHandler } from './use-two-factor-error-handler';
import { useDisableTwoFactor } from '@/hooks/mutations/use-two-factor';

interface DisableTwoFactorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const DisableTwoFactorDialog = ({ open, onOpenChange }: DisableTwoFactorDialogProps) => {
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [mode, setMode] = useState<TwoFactorCodeMode>('totp');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const mutation = useDisableTwoFactor();

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const handleError = useTwoFactorErrorHandler(close);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setPasswordError('Enter your current password');
      return;
    }
    if (!isCompleteCode(code, mode)) {
      setCodeError('Enter the 6-digit code from your authenticator app or a recovery code');
      return;
    }
    try {
      await mutation.mutateAsync({ password, code });
      toast.success('Two-factor authentication is off', {
        description:
          'You can now delete the Servix OS entry from your authenticator app. Its codes no longer work.',
      });
      close();
    } catch (err) {
      const action = handleError(err);
      if (!action) return;
      if (action.kind === 'password') {
        setPasswordError(action.message);
        return;
      }
      if (action.kind === 'locked') setIsLocked(true);
      setCode('');
      setCodeError(action.message);
    }
  };

  const busy = mutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Turn off two-factor authentication</DialogTitle>
          <DialogDescription>
            Your account will be protected by your password only. Lost your phone? Use one of
            your recovery codes instead of an app code. Afterwards, delete the Servix OS entry
            from your authenticator app: its codes will stop working.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className='space-y-4'>
          <div className='space-y-2'>
            <Label htmlFor='two-factor-disable-password'>Current password</Label>
            <PasswordInput
              id='two-factor-disable-password'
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

          <CodeField
            id='two-factor-disable-code'
            mode={mode}
            onModeChange={setMode}
            value={code}
            onChange={(v) => {
              setCode(v);
              if (!isLocked) setCodeError('');
            }}
            error={codeError}
            disabled={busy || isLocked}
          />

          <Button
            type='submit'
            variant='destructive'
            className='w-full'
            disabled={busy || isLocked || !password || !isCompleteCode(code, mode)}
          >
            {busy && <Loader2 size={14} className='animate-spin' />}
            Turn off
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default DisableTwoFactorDialog;
