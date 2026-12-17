'use client';

import { useForm } from 'react-hook-form';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { toast } from '@/components/ui/sonner';
import SuggestPasswordButton from '@/components/SuggestPasswordButton';
import { HttpError } from '@/common/network/http-client';
import { useUpdatePasswordMutation } from '@/hooks/mutations/use-settings';
import { cn } from '@/lib/utils';
import { useT } from '@/i18n/I18nProvider';

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface PasswordUpdateFormProps {
  onUpdated?: () => void;
  /** Stack the new/confirm fields instead of side by side (dialogs, narrow cards). */
  stacked?: boolean;
  submitLabel?: string;
  /** Extra actions shown beside the submit button, such as "Remind me later". */
  secondaryAction?: React.ReactNode;
}

/** Current/new/confirm password form for the signed-in user (PATCH /settings/password). */
const PasswordUpdateForm = ({
  onUpdated,
  stacked = false,
  submitLabel,
  secondaryAction,
}: PasswordUpdateFormProps) => {
  const t = useT();
  const passwordMutation = useUpdatePasswordMutation();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<PasswordForm>({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await passwordMutation.mutateAsync(values);
      toast.success(t('settings.password.updated'));
      reset();
      onUpdated?.();
    } catch (err) {
      // The API message is already in the user's language; place it by status,
      // never by matching English words
      const msg = err instanceof Error ? err.message : '';
      if (err instanceof HttpError && err.status === 401) {
        setError('currentPassword', { message: t('settings.password.wrongCurrent') });
      } else if (err instanceof HttpError && err.status === 400 && msg) {
        setError('newPassword', { message: msg });
      } else {
        toast.error(msg || t('settings.password.failed'));
      }
    }
  });

  const applySuggestion = (password: string) => {
    setValue('newPassword', password, { shouldValidate: true });
    setValue('confirmPassword', password, { shouldValidate: true });
  };

  return (
    <form onSubmit={onSubmit} className='space-y-4'>
      <div className='space-y-2'>
        <Label htmlFor='current-pw'>{t('settings.password.current')}</Label>
        <PasswordInput
          id='current-pw'
          autoComplete='current-password'
          {...register('currentPassword', {
            required: t('settings.password.currentRequired'),
          })}
        />
        {errors.currentPassword && (
          <p className='text-xs text-destructive'>{errors.currentPassword.message}</p>
        )}
      </div>
      <div className={cn('grid gap-4', !stacked && 'sm:grid-cols-2')}>
        <div className='space-y-2'>
          <div className='flex min-h-5 items-center justify-between gap-2'>
            <Label htmlFor='new-pw'>{t('settings.password.new')}</Label>
            <SuggestPasswordButton
              onSuggest={applySuggestion}
              disabled={passwordMutation.isPending}
            />
          </div>
          <PasswordInput
            id='new-pw'
            autoComplete='new-password'
            {...register('newPassword', {
              required: t('settings.password.newRequired'),
            })}
          />
          {errors.newPassword && (
            <p className='text-xs text-destructive'>{errors.newPassword.message}</p>
          )}
        </div>
        <div className='space-y-2'>
          <div className='flex min-h-5 items-center'>
            <Label htmlFor='confirm-pw'>{t('settings.password.confirm')}</Label>
          </div>
          <PasswordInput
            id='confirm-pw'
            autoComplete='new-password'
            {...register('confirmPassword', {
              required: t('settings.password.confirmRequired'),
              validate: (value) =>
                value === getValues('newPassword') || t('settings.password.mismatch'),
            })}
          />
          {errors.confirmPassword && (
            <p className='text-xs text-destructive'>{errors.confirmPassword.message}</p>
          )}
        </div>
      </div>
      <div className='flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
        {secondaryAction}
        <Button type='submit' className='w-full sm:w-auto' disabled={passwordMutation.isPending}>
          {passwordMutation.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
          {submitLabel ?? t('settings.password.submit')}
        </Button>
      </div>
    </form>
  );
};

export default PasswordUpdateForm;
