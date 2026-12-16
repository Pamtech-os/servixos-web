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

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
});

/**
 * Asks the signed-in user to update a password that is a month old. "Remind
 * me later" (or closing) puts it off for a day; after the grace period the
 * PasswordUpdateGate takes over and the update is no longer optional.
 */
const PasswordReminderDialog = () => {
  const { data: me } = useMe();
  const snooze = useSnoozePasswordReminderMutation();
  const age = me?.passwordAge;
  const isOpen = age?.status === 'due' && !age.snoozedUntil;

  if (!age || !isOpen) return null;

  const remindLater = () => {
    if (snooze.isPending) return;
    snooze.mutate(undefined, {
      onError: (err) =>
        toast.error(err instanceof Error ? err.message : 'Could not snooze the reminder'),
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && remindLater()}>
      <DialogContent className='max-w-md'>
        <DialogHeader>
          <span className='mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400'>
            <KeyRound size={20} />
          </span>
          <DialogTitle>Time to update your password</DialogTitle>
          <DialogDescription>
            You last changed it on {dateFormatter.format(new Date(age.changedAt))}. Please set a new
            one. After {dateFormatter.format(new Date(age.forceAt))} you&apos;ll need to update it
            before you can keep using ServixOS.
          </DialogDescription>
        </DialogHeader>
        <PasswordUpdateForm
          stacked
          submitLabel='Update now'
          secondaryAction={
            <Button
              type='button'
              variant='ghost'
              className='w-full sm:w-auto'
              onClick={remindLater}
              disabled={snooze.isPending}
            >
              Remind me later
            </Button>
          }
        />
      </DialogContent>
    </Dialog>
  );
};

export default PasswordReminderDialog;
