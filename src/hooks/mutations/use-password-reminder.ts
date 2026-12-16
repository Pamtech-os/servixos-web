'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { auth as authApi } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { ME_KEY } from '@/hooks/queries/use-me';

/** "Remind me later" on the monthly password reminder. */
export function useSnoozePasswordReminderMutation() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authApi.snoozePasswordReminder(businessId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [ME_KEY] }),
  });
}
