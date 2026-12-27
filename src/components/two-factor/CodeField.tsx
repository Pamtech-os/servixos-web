'use client';

import { useT } from '@/i18n/I18nProvider';
import { Label } from '@/components/ui/label';
import TwoFactorCodeInput, { type TwoFactorCodeMode } from './TwoFactorCodeInput';

interface CodeFieldProps {
  id: string;
  mode: TwoFactorCodeMode;
  onModeChange: (mode: TwoFactorCodeMode) => void;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

/** App-code input with a "Use a recovery code" toggle, for the settings dialogs. */
const CodeField = ({
  id,
  mode,
  onModeChange,
  value,
  onChange,
  error,
  disabled,
  autoFocus,
}: CodeFieldProps) => {
  const t = useT();
  return (
    <div className='space-y-2'>
      <div className='flex items-center justify-between'>
        <Label htmlFor={id}>{mode === 'totp' ? t('twoFactor.authenticatorCode') : t('twoFactor.recoveryCode')}</Label>
        <button
          type='button'
          onClick={() => {
            onModeChange(mode === 'totp' ? 'recovery' : 'totp');
            onChange('');
          }}
          disabled={disabled}
          className='text-xs font-medium text-primary hover:underline disabled:opacity-50'
        >
          {mode === 'totp' ? t('twoFactor.useRecovery') : t('twoFactor.useApp')}
        </button>
      </div>
      <TwoFactorCodeInput
        id={id}
        mode={mode}
        value={value}
        onChange={onChange}
        error={error}
        disabled={disabled}
        autoFocus={autoFocus}
      />
    </div>
  );
};

export default CodeField;
