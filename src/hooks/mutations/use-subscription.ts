'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  subscription,
  type SubscribeInput,
  type UpgradePlanInput,
} from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { SUBSCRIPTION_ME_KEY, SUBSCRIPTION_TRANSACTIONS_KEY } from '@/hooks/queries/use-subscription';

export function useSetupIntentMutation() {
  const { businessId } = useBusinessAuth();

  return useMutation({
    mutationFn: () => subscription.setupIntent(businessId),
  });
}

export function useSubscribeMutation() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'payment' },
    mutationFn: (input: SubscribeInput) => subscription.subscribe(businessId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_ME_KEY, businessId] });
    },
  });
}

export function useUpgradePlanMutation() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'plan' },
    mutationFn: (input: UpgradePlanInput) => subscription.upgrade(businessId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_ME_KEY, businessId] });
    },
  });
}

function useRefreshSubscription() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return () => {
    void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_ME_KEY, businessId] });
    void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_TRANSACTIONS_KEY, businessId] });
  };
}

export function useDowngradePlanMutation() {
  const { businessId } = useBusinessAuth();
  const refresh = useRefreshSubscription();

  return useMutation({
    meta: { processing: 'plan' },
    mutationFn: (plan: string) => subscription.downgrade(businessId, plan),
    // Refresh on errors too: a 400 usually means this screen is stale.
    onSettled: refresh,
  });
}

export function useUndoDowngradeMutation() {
  const { businessId } = useBusinessAuth();
  const refresh = useRefreshSubscription();

  return useMutation({
    meta: { processing: 'plan' },
    mutationFn: () => subscription.undoDowngrade(businessId),
    onSettled: refresh,
  });
}

export function useCancelSubscriptionMutation() {
  const { businessId } = useBusinessAuth();
  const refresh = useRefreshSubscription();

  return useMutation({
    meta: { processing: 'plan' },
    mutationFn: () => subscription.cancel(businessId),
    // Refresh on errors too: a 400/404 means this screen is stale.
    onSettled: refresh,
  });
}

export function useResumeSubscriptionMutation() {
  const { businessId } = useBusinessAuth();
  const refresh = useRefreshSubscription();

  return useMutation({
    meta: { processing: 'plan' },
    mutationFn: () => subscription.resume(businessId),
    onSettled: refresh,
  });
}

export function usePayNowMutation() {
  const { businessId } = useBusinessAuth();

  return useMutation({
    meta: { processing: 'payment' },
    mutationFn: () => subscription.payNow(businessId),
  });
}
