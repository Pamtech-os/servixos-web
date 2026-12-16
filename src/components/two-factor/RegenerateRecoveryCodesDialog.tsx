'use client';

import { useT } from '@/i18n/I18nProvider';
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
import CodeField from './CodeField';
import RecoveryCodesPanel from './RecoveryCodesPanel';
import { isCompleteCode, type TwoFactorCodeMode } from './TwoFactorCodeInput';
import { useTwoFactorErrorHandler } from './use-two-factor-error-handler';
import { useRegenerateRecoveryCodes } from '@/hooks/mutations/use-two-factor';

interface RegenerateRecoveryCodesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const RegenerateRecoveryCodesDialog = ({
  open,
  onOpenChange,
}: RegenerateRecoveryCodesDialogProps) => {
  const t = useT();
  const [mode, setMode] = useState<TwoFactorCodeMode>('totp');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const mutation = useRegenerateRecoveryCodes();

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const handleError = useTwoFactorErrorHandler(close);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCompleteCode(code, mode)) {
      setCodeError(t('twoFactor.enterEither'));
      return;
    }
    try {
      const data = await mutation.mutateAsync(code);
      setRecoveryCodes(data.recoveryCodes);
    } catch (err) {
      const action = handleError(err);
      if (!action) return;
      if (action.kind === 'locked') setIsLocked(true);
      setCode('');
      setCodeError(action.message);
    }
  };

  // New codes are shown once, so the dialog only closes through "Done".
  const isShowingCodes = recoveryCodes !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next || !isShowingCodes) onOpenChange(next);
      }}
    >
      <DialogContent
        className={isShowingCodes ? 'sm:max-w-md [&>button:last-child]:hidden' : 'sm:max-w-md'}
        onEscapeKeyDown={(e) => isShowingCodes && e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            {isShowingCodes ? t('twoFactor.yourNewCodes') : t('twoFactor.newCodes')}
          </DialogTitle>
          {!isShowingCodes && (
            <DialogDescription>
              {t('twoFactor.regenerateDescription')}
            </DialogDescription>
          )}
        </DialogHeader>

        {recoveryCodes ? (
          <RecoveryCodesPanel codes={recoveryCodes} onDone={close} />
        ) : (
          <form onSubmit={handleSubmit} className='space-y-4'>
            <CodeField
              id='two-factor-regenerate-code'
              mode={mode}
              onModeChange={setMode}
              value={code}
              onChange={(v) => {
                setCode(v);
                if (!isLocked) setCodeError('');
              }}
              error={codeError}
              disabled={mutation.isPending || isLocked}
              autoFocus
            />
            <Button
              type='submit'
              className='w-full'
              disabled={mutation.isPending || isLocked || !isCompleteCode(code, mode)}
            >
              {mutation.isPending && <Loader2 size={14} className='animate-spin' />}
              {t('twoFactor.getNewCodes')}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default RegenerateRecoveryCodesDialog;
