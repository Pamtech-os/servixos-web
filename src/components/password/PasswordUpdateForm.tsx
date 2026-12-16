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
  submitLabel = 'Update Password',
  secondaryAction,
}: PasswordUpdateFormProps) => {
  const passwordMutation = useUpdatePasswordMutation();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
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
      toast.success('Password updated');
      reset();
      onUpdated?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      const isWrongPassword =
        (err instanceof HttpError && err.status === 401) || msg.toLowerCase().includes('incorrect');

      if (isWrongPassword) {
        setError('currentPassword', {
          message: 'Current password is incorrect',
        });
      } else if (
        ['uppercase', 'number', 'characters', 'too common'].some((part) => msg.includes(part))
      ) {
        setError('newPassword', { message: msg });
      } else if (msg.toLowerCase().includes('match')) {
        setError('confirmPassword', { message: msg });
      } else {
        toast.error(msg || 'Failed to update password');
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
        <Label htmlFor='current-pw'>Current Password</Label>
        <PasswordInput
          id='current-pw'
          autoComplete='current-password'
          {...register('currentPassword', {
            required: 'Current password is required',
          })}
        />
        {errors.currentPassword && (
          <p className='text-xs text-destructive'>{errors.currentPassword.message}</p>
        )}
      </div>
      <div className={cn('grid gap-4', !stacked && 'sm:grid-cols-2')}>
        <div className='space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <Label htmlFor='new-pw'>New Password</Label>
            <SuggestPasswordButton
              onSuggest={applySuggestion}
              disabled={passwordMutation.isPending}
            />
          </div>
          <PasswordInput
            id='new-pw'
            autoComplete='new-password'
            {...register('newPassword', {
              required: 'New password is required',
            })}
          />
          {errors.newPassword && (
            <p className='text-xs text-destructive'>{errors.newPassword.message}</p>
          )}
        </div>
        <div className='space-y-2'>
          <Label htmlFor='confirm-pw'>Confirm Password</Label>
          <PasswordInput
            id='confirm-pw'
            autoComplete='new-password'
            {...register('confirmPassword', {
              required: 'Please confirm your password',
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
          {passwordMutation.isPending && <Loader2 size={14} className='mr-2 animate-spin' />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
};

export default PasswordUpdateForm;
