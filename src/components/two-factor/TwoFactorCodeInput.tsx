'use client';

import { forwardRef } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export type TwoFactorCodeMode = 'totp' | 'recovery';

const RECOVERY_CODE_LENGTH = 10;

/** Recovery codes ignore case, spaces and the dash, so only the 10 significant characters count. */
export function isCompleteCode(code: string, mode: TwoFactorCodeMode): boolean {
  if (mode === 'totp') return /^\d{6}$/.test(code);
  return code.replace(/[\s-]/g, '').length === RECOVERY_CODE_LENGTH;
}

interface TwoFactorCodeInputProps {
  id: string;
  mode: TwoFactorCodeMode;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

const TwoFactorCodeInput = forwardRef<HTMLInputElement, TwoFactorCodeInputProps>(
  ({ id, mode, value, onChange, error, disabled, autoFocus, className }, ref) => {
    const isTotp = mode === 'totp';
    return (
      <div className='space-y-1.5'>
        <Input
          ref={ref}
          id={id}
          type='text'
          inputMode={isTotp ? 'numeric' : 'text'}
          autoComplete={isTotp ? 'one-time-code' : 'off'}
          autoCapitalize={isTotp ? undefined : 'characters'}
          spellCheck={false}
          // Recovery codes may be typed with the dash (ABCDE-FGHJK), so allow 11 characters.
          maxLength={isTotp ? 6 : RECOVERY_CODE_LENGTH + 1}
          placeholder={isTotp ? '000000' : 'ABCDE-FGHJK'}
          value={value}
          onChange={(e) =>
            onChange(isTotp ? e.target.value.replace(/\D/g, '') : e.target.value.toUpperCase())
          }
          disabled={disabled}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(
            'text-center font-mono text-lg tracking-[0.3em]',
            error && 'border-destructive',
            className
          )}
        />
        {error && (
          <p id={`${id}-error`} className='text-xs text-destructive'>
            {error}
          </p>
        )}
      </div>
    );
  }
);
TwoFactorCodeInput.displayName = 'TwoFactorCodeInput';

export default TwoFactorCodeInput;
