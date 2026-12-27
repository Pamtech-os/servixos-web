'use client';

import { useRef } from 'react';
import { CheckCircle2, Gift, Loader2, Lock } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useReferralCodeCheck } from '@/hooks/queries/use-referrals';
import { getApiErrorMessage } from '@/common/network/http-client';
import { MAX_REFERRAL_CODE_LENGTH } from '@/lib/api-client';
import { normalizeReferralCode } from '@/lib/referral-code-store';
import { cn } from '@/lib/utils';

export const REFERRAL_INPUT_ATTR = 'data-referral-code-input';

type ReferralCodeFieldProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** The code last committed (blur, Enter or paste); only this one is checked against the API. */
  checkedCode: string;
  onCommit: (value: string) => void;
  /** A referral 400 from creating the business; wins over the check result. */
  submitError?: string;
  disabled?: boolean;
};

const ReferralCodeField = ({
  id,
  value,
  onChange,
  checkedCode,
  onCommit,
  submitError,
  disabled,
}: ReferralCodeFieldProps) => {
  const t = useT();
  const check = useReferralCodeCheck(checkedCode);
  // The result only describes the field while it still holds the code that was checked.
  const isCurrent = !!checkedCode && normalizeReferralCode(value) === checkedCode;
  const error = submitError ?? (isCurrent && check.isError ? getApiErrorMessage(check.error) : undefined);
  // A valid code is locked in; only an invalid one (or one refused at submit) stays editable.
  const locked = isCurrent && !!check.data && !error;
  // A paste is checked at once, without waiting for the field to lose focus.
  const pasted = useRef(false);
  const hintId = `${id}-hint`;

  return (
    <div className='space-y-2 rounded-xl border border-border bg-card p-4'>
      <div className='flex items-center gap-2'>
        <Gift className='h-4 w-4 text-primary' />
        <Label htmlFor={id}>{t('referrals.fieldLabel')}</Label>
      </div>
      <p className='text-xs text-muted-foreground'>{t('referrals.fieldHint')}</p>
      <div className='relative'>
        <Input
          id={id}
          {...{ [REFERRAL_INPUT_ATTR]: '' }}
          value={value}
          onPaste={() => {
            pasted.current = true;
          }}
          onChange={(e) => {
            onChange(e.target.value);
            if (pasted.current) {
              pasted.current = false;
              onCommit(e.target.value);
            }
          }}
          onBlur={() => !locked && onCommit(value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !locked) onCommit(value);
          }}
          maxLength={MAX_REFERRAL_CODE_LENGTH}
          placeholder={t('referrals.fieldPlaceholder')}
          autoComplete='off'
          spellCheck={false}
          readOnly={locked}
          disabled={disabled}
          aria-invalid={!!error}
          aria-describedby={hintId}
          className={cn(
            'uppercase placeholder:normal-case',
            error && 'border-destructive',
            locked && 'cursor-default border-emerald-500/40 bg-muted/40 pe-9 focus-visible:ring-0'
          )}
        />
        {locked && (
          <Lock
            className='pointer-events-none absolute end-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground'
            aria-hidden
          />
        )}
      </div>
      <div id={hintId} aria-live='polite' className='min-h-4 text-xs'>
        {error ? (
          <p className='text-destructive'>{error}</p>
        ) : isCurrent && check.isFetching ? (
          <p className='flex items-center gap-1.5 text-muted-foreground'>
            <Loader2 className='h-3 w-3 animate-spin' /> {t('referrals.checking')}
          </p>
        ) : isCurrent && check.data ? (
          <p className='flex items-center gap-1.5 text-emerald-500'>
            <CheckCircle2 className='h-3.5 w-3.5' />
            {t('referrals.validDiscount', { percent: check.data.discountPercent })}
          </p>
        ) : null}
      </div>
    </div>
  );
};

export default ReferralCodeField;
