'use client';

import { CheckCircle2, Gift, Loader2 } from 'lucide-react';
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
  /** The code last committed on blur; only this one is checked against the API. */
  checkedCode: string;
  onCommit: () => void;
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
  const hintId = `${id}-hint`;

  return (
    <div className='space-y-2 rounded-xl border border-border bg-card p-4'>
      <div className='flex items-center gap-2'>
        <Gift className='h-4 w-4 text-primary' />
        <Label htmlFor={id}>{t('referrals.fieldLabel')}</Label>
      </div>
      <p className='text-xs text-muted-foreground'>{t('referrals.fieldHint')}</p>
      <Input
        id={id}
        {...{ [REFERRAL_INPUT_ATTR]: '' }}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onCommit();
        }}
        maxLength={MAX_REFERRAL_CODE_LENGTH}
        placeholder={t('referrals.fieldPlaceholder')}
        autoComplete='off'
        spellCheck={false}
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={hintId}
        className={cn('uppercase placeholder:normal-case', error && 'border-destructive')}
      />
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
