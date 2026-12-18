import { protectedGet, publicGet } from './core';
import type { PaginationMeta } from '@/lib/pagination';

// ─── Types ────────────────────────────────────────────────────────────────────

export type ReferralStatus = 'pending' | 'qualified' | 'rewarded' | 'void' | 'expired';
export type ReferralVoidReason = 'self_referral' | 'payment_reversed' | 'admin';

export interface ReferralTerms {
  enabled: boolean;
  refereeDiscountPercent: number;
  referrerRewardPercent: number;
  holdDays: number;
  rewardExpiryDays: number;
  maxRewardsPerYear: number;
}

/** Amounts are in the currency's minor unit (980 = $9.80). */
export interface ReferralMoney {
  amount: number;
  currency: string;
}

export interface AppliedReferralMoney extends ReferralMoney {
  appliedAt: string;
}

export interface ReferralSummary {
  code: string;
  shareUrl: string;
  terms: ReferralTerms;
  stats: Record<ReferralStatus | 'total', number>;
  /** One entry per currency; currency is lowercase. */
  rewardsEarned: (ReferralMoney & { count: number })[];
  /** Null when this business signed up without a code. */
  referredBy: {
    code: string;
    status: ReferralStatus;
    discountPercent: number;
    /** Null until the discount is applied; currency is uppercase. */
    discount: AppliedReferralMoney | null;
  } | null;
}

export interface Referral {
  id: string;
  businessName: string;
  status: ReferralStatus;
  rewardPercent: number;
  /** Set once rewarded; currency is uppercase. */
  reward: AppliedReferralMoney | null;
  qualifiedAt: string | null;
  /** End of the hold period. */
  rewardAvailableAt: string | null;
  expiresAt: string | null;
  voidReason: ReferralVoidReason | null;
  createdAt: string;
}

export interface ReferralListQuery {
  status?: ReferralStatus;
  page?: number;
  limit?: number;
}

export interface ReferralCodeCheck {
  code: string;
  discountPercent: number;
}

export const MAX_REFERRAL_CODE_LENGTH = 32;

// ─── API ──────────────────────────────────────────────────────────────────────

export const referrals = {
  /** Public and limited to 10 requests a minute per IP, so check on blur, not per keystroke. */
  checkCode: (code: string) =>
    publicGet<ReferralCodeCheck>(`/referrals/codes/${encodeURIComponent(code)}`),

  /** Owner only. */
  summary: async (businessId: string): Promise<ReferralSummary> => {
    const envelope = await protectedGet<ReferralSummary>('/referrals/summary', businessId);
    return envelope.data;
  },

  /** Owner only. Newest first; limit is at most 100. */
  list: async (
    businessId: string,
    query: ReferralListQuery = {}
  ): Promise<{ data: Referral[]; meta: PaginationMeta }> => {
    const params = new URLSearchParams();
    if (query.status) params.set('status', query.status);
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));
    const qs = params.toString();
    const envelope = await protectedGet<Referral[]>(`/referrals${qs ? `?${qs}` : ''}`, businessId);
    return { data: envelope.data, meta: envelope.meta! };
  },
};
