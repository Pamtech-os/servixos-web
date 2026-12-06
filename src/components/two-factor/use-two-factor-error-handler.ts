'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/contexts/AuthContext';
import { TWO_FACTOR_STATUS_KEY } from '@/hooks/queries/use-two-factor';
import { classifyTwoFactorError, type TwoFactorErrorAction } from './two-factor-errors';

type LocalAction = Extract<
  TwoFactorErrorAction,
  { kind: 'password' | 'code' | 'locked' | 'restartSetup' }
>;

/**
 * Handles the errors that affect the whole screen (sign out, stale status, generic) and
 * returns the field-level ones for the dialog to show inline. `onStale` closes the dialog.
 */
export function useTwoFactorErrorHandler(onStale: () => void) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { logout } = useAuth();

  return useCallback(
    (err: unknown): LocalAction | null => {
      const action = classifyTwoFactorError(err);
      switch (action.kind) {
        case 'signOut':
          toast.error(action.message);
          logout();
          router.replace('/login');
          return null;
        case 'refreshStatus':
          toast.error(action.message);
          void queryClient.invalidateQueries({ queryKey: [TWO_FACTOR_STATUS_KEY] });
          onStale();
          return null;
        case 'toast':
          toast.error(action.message);
          return null;
        default:
          return action;
      }
    },
    [logout, onStale, queryClient, router]
  );
}
