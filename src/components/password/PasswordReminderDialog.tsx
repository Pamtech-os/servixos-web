'use client';

import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import PasswordUpdateForm from '@/components/password/PasswordUpdateForm';
import { useSnoozePasswordReminderMutation } from '@/hooks/mutations/use-password-reminder';
import { useMe } from '@/hooks/queries/use-me';
import { useI18n } from '@/i18n/I18nProvider';

/**
 * Asks the signed-in user to update a password that is a month old. "Remind
 * me later" (or closing) puts it off for a day; after the grace period the
 * PasswordUpdateGate takes over and the update is no longer optional.
 */
const PasswordReminderDialog = () => {
  const { data: me } = useMe();
  const snooze = useSnoozePasswordReminderMutation();
  const { t, language } = useI18n();
  const age = me?.passwordAge;
  const isOpen = age?.status === 'due' && !age.snoozedUntil;

  if (!age || !isOpen) return null;
  const formatDate = (iso: string) =>
    new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(iso));

  const remindLater = () => {
    if (snooze.isPending) return;
    snooze.mutate(undefined, {
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : t('passwordReminder.snoozeFailed')),
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && remindLater()}>
      <DialogContent className='max-w-md'>
        <DialogHeader>
          <span className='mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400'>
            <KeyRound size={20} />
          </span>
          <DialogTitle>{t('passwordReminder.title')}</DialogTitle>
          <DialogDescription>
            {t('passwordReminder.body', {
              changed: formatDate(age.changedAt),
              force: formatDate(age.forceAt),
            })}
          </DialogDescription>
        </DialogHeader>
        <PasswordUpdateForm
          stacked
          submitLabel={t('passwordReminder.updateNow')}
          secondaryAction={
            <Button
              type='button'
              variant='ghost'
              className='w-full sm:w-auto'
              onClick={remindLater}
              disabled={snooze.isPending}
            >
              {t('passwordReminder.remindLater')}
            </Button>
          }
        />
      </DialogContent>
    </Dialog>
  );
};

export default PasswordReminderDialog;
