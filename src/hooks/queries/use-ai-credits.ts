'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { aiCredits, type AiCreditPurchasesQuery } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const AI_CREDITS_KEY = 'ai-credits';
export const AI_CREDIT_PACKS_KEY = 'ai-credit-packs';
export const AI_CREDIT_PURCHASES_KEY = 'ai-credit-purchases';

/** Owner only: employees get 403, so callers pass `enabled` from the user's role. */
export function useAiCreditsSummary(enabled = true) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [AI_CREDITS_KEY, businessId],
    queryFn: () => aiCredits.summary(businessId),
    enabled: isReady && enabled,
  });
}

export function useAiCreditPacks(enabled = true) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [AI_CREDIT_PACKS_KEY, businessId],
    queryFn: () => aiCredits.packs(businessId),
    enabled: isReady && enabled,
    staleTime: 5 * 60_000,
  });
}

export function useAiCreditPurchases(query: AiCreditPurchasesQuery, enabled = true) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [AI_CREDIT_PURCHASES_KEY, businessId, query],
    queryFn: () => aiCredits.purchases(businessId, query),
    enabled: isReady && enabled,
    placeholderData: keepPreviousData,
  });
}
