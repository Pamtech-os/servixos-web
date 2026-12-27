'use client';

import { useCallback, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { aiCredits, startSubscriptionNow, type AiCreditPackId } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { trackProcessing } from '@/common/state/processing';
import { AI_CREDITS_KEY, AI_CREDIT_PURCHASES_KEY } from '@/hooks/queries/use-ai-credits';
import {
  SUBSCRIPTION_ME_KEY,
  SUBSCRIPTION_TRANSACTIONS_KEY,
} from '@/hooks/queries/use-subscription';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Refetches the meter and the purchase list, e.g. after a pack is credited. */
export function useRefreshAiCredits() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [AI_CREDITS_KEY, businessId] });
    void queryClient.invalidateQueries({ queryKey: [AI_CREDIT_PURCHASES_KEY, businessId] });
  }, [queryClient, businessId]);
}

/** Opens Stripe Checkout for a pack; the page leaves for Stripe on success. */
export function useBuyAiCreditPack() {
  const { businessId } = useBusinessAuth();

  return useMutation({
    meta: { processing: 'redirecting' },
    mutationFn: (packId: AiCreditPackId) => aiCredits.purchase(businessId, packId),
    onSuccess: ({ url }) => window.location.assign(url),
  });
}

export function useConfirmAiCreditPurchase() {
  const { businessId } = useBusinessAuth();

  return useCallback(
    (sessionId: string) => aiCredits.confirm(businessId, sessionId),
    [businessId]
  );
}

// The plan turns active through the payment webhook, usually within a few seconds.
const START_POLL_INTERVAL_MS = 2_000;
const START_POLL_ATTEMPTS = 10;

/**
 * Ends the trial now. Resolves with the API's (translated) message, then keeps `isActivating`
 * true while it polls the meter until the trial is over, for up to about 20 seconds.
 */
export function useStartSubscriptionNow() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();
  const [isActivating, setIsActivating] = useState(false);

  const mutation = useMutation({
    meta: { processing: 'payment' },
    mutationFn: () => startSubscriptionNow(businessId),
    onError: () => {
      // A 400 usually means this screen is stale (already started, set to cancel, no card).
      void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_ME_KEY, businessId] });
    },
  });

  const waitUntilActive = useCallback(async () => {
    setIsActivating(true);
    try {
      for (let attempt = 0; attempt < START_POLL_ATTEMPTS; attempt++) {
        await sleep(START_POLL_INTERVAL_MS);
        const summary = await queryClient
          .fetchQuery({
            queryKey: [AI_CREDITS_KEY, businessId],
            queryFn: () => aiCredits.summary(businessId),
            staleTime: 0,
          })
          .catch(() => null);
        if (summary && !summary.isTrial) break;
      }
    } finally {
      setIsActivating(false);
      void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_ME_KEY, businessId] });
      void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_TRANSACTIONS_KEY, businessId] });
    }
  }, [queryClient, businessId]);

  const { mutateAsync } = mutation;
  const start = useCallback(async (): Promise<string> => {
    const { message } = await mutateAsync();
    // The modal stays up until the plan turns active, not just until the request returns.
    void trackProcessing('payment', waitUntilActive());
    return message;
  }, [mutateAsync, waitUntilActive]);

  return { start, isPending: mutation.isPending, isActivating };
}
