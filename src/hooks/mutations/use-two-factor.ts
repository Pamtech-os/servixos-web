'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { twoFactor, type TwoFactorDisableInput, type TwoFactorVerifyInput } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { TWO_FACTOR_STATUS_KEY } from '@/hooks/queries/use-two-factor';

export function useVerifyTwoFactor() {
  return useMutation({
    mutationFn: (input: TwoFactorVerifyInput) => twoFactor.verify(input),
  });
}

function useInvalidateStatus() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: [TWO_FACTOR_STATUS_KEY] });
}

export function useTwoFactorSetup() {
  const { businessId } = useBusinessAuth();
  return useMutation({
    mutationFn: (password: string) => twoFactor.setup(businessId, password),
  });
}

export function useEnableTwoFactor() {
  const { businessId } = useBusinessAuth();
  const invalidate = useInvalidateStatus();
  return useMutation({
    mutationFn: (code: string) => twoFactor.enable(businessId, code),
    onSuccess: () => void invalidate(),
  });
}

export function useDisableTwoFactor() {
  const { businessId } = useBusinessAuth();
  const invalidate = useInvalidateStatus();
  return useMutation({
    mutationFn: (input: TwoFactorDisableInput) => twoFactor.disable(businessId, input),
    onSuccess: () => void invalidate(),
  });
}

export function useRegenerateRecoveryCodes() {
  const { businessId } = useBusinessAuth();
  const invalidate = useInvalidateStatus();
  return useMutation({
    mutationFn: (code: string) => twoFactor.regenerateRecoveryCodes(businessId, code),
    onSuccess: () => void invalidate(),
  });
}
