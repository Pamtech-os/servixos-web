'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { referrals, type ReferralListQuery } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const REFERRAL_SUMMARY_KEY = 'referral-summary';
export const REFERRALS_KEY = 'referrals';
export const REFERRAL_CODE_CHECK_KEY = 'referral-code-check';

/** Owner only: employees get 403, so callers pass `enabled` from the user's role. */
export function useReferralSummary(enabled = true) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [REFERRAL_SUMMARY_KEY, businessId],
    queryFn: () => referrals.summary(businessId),
    enabled: isReady && enabled,
  });
}

export function useReferrals(query: ReferralListQuery, enabled = true) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [REFERRALS_KEY, businessId, query],
    queryFn: () => referrals.list(businessId, query),
    enabled: isReady && enabled,
    placeholderData: keepPreviousData,
  });
}

/**
 * Checks a code against the public, rate-limited endpoint. Results are cached per code,
 * so blurring the field again on an unchanged code costs no request.
 */
export function useReferralCodeCheck(code: string) {
  return useQuery({
    queryKey: [REFERRAL_CODE_CHECK_KEY, code],
    queryFn: () => referrals.checkCode(code),
    enabled: !!code,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
