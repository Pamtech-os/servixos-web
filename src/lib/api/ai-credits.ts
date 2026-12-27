import { protectedGet, protectedRequest, protectedRequestWithMessage } from './core';
import type { PaginationMeta } from '@/lib/pagination';

// Every /ai-credits route is owner only: employees get 403, so callers gate on the role.

// ─── Types ────────────────────────────────────────────────────────────────────

/** The charged AI actions, as the API keys them. */
export type AiCreditFeature = 'advisor' | 'learning' | 'guidance-plan' | 'contract' | 'price-estimate';

export const AI_CREDIT_FEATURES: readonly AiCreditFeature[] = [
  'advisor',
  'learning',
  'guidance-plan',
  'contract',
  'price-estimate',
];

export type AiCreditPackId = 'small' | 'medium' | 'large' | (string & {});

/** Credits are rounded to 2 decimals: floor what is left and ceil what is used before showing them. */
export interface AiCreditsSummary {
  plan: string;
  isTrial: boolean;
  period: { start: string; end: string; resetsAt: string };
  included: {
    allowance: number;
    rollover: number;
    used: number;
    /** allowance + rollover − used, floored at 0. */
    remaining: number;
    /** Whole number against allowance + rollover, capped at 100. */
    percentUsed: number;
  };
  purchased: { remaining: number; nextExpiryAt: string | null };
  totalRemaining: number;
  approxActionsLeft: number;
  usageByFeature: Partial<Record<AiCreditFeature, number>>;
  /** Typical credits per action. */
  estimates: Partial<Record<AiCreditFeature, number>>;
  canPurchase: boolean;
  /** Already translated; null when canPurchase is true. */
  purchaseBlockedReason: string | null;
  /** False: usage is tracked but never blocks, and packs are not sold. */
  enforced: boolean;
}

export interface AiCreditPack {
  id: AiCreditPackId;
  credits: number;
  /** US cents; packs are always charged in USD. */
  priceUsd: number;
  currency: string;
  approxActions: number;
}

export interface AiCreditCheckout {
  url: string;
  sessionId: string;
}

export interface AiCreditPurchaseConfirmation {
  credited: boolean;
  credits: number | null;
}

export interface AiCreditLot {
  id: string;
  /** "grant" = added by ServixOS support. */
  source: 'purchase' | 'grant';
  packId: AiCreditPackId | null;
  credits: number;
  remaining: number;
  /** Minor units; null for grants. */
  amountPaid: number | null;
  currency: string | null;
  expiresAt: string;
  /** Refunded or disputed: its unspent credits were removed. */
  revoked: boolean;
  createdAt: string;
}

export interface AiCreditPurchasesQuery {
  page?: number;
  /** At most 100. */
  limit?: number;
}

/** Stripe Checkout session ids, as the confirm endpoint accepts them. */
export const CHECKOUT_SESSION_ID_PATTERN = /^cs_(test|live)_[A-Za-z0-9]+$/;

// ─── API ──────────────────────────────────────────────────────────────────────

export const aiCredits = {
  summary: async (businessId: string): Promise<AiCreditsSummary> => {
    const envelope = await protectedGet<AiCreditsSummary>('/ai-credits', businessId);
    return envelope.data;
  },

  packs: async (businessId: string): Promise<AiCreditPack[]> => {
    const envelope = await protectedGet<AiCreditPack[]>('/ai-credits/packs', businessId);
    return envelope.data;
  },

  /** Opens Stripe Checkout. A second click within a minute returns the same session. */
  purchase: (businessId: string, packId: AiCreditPackId): Promise<AiCreditCheckout> =>
    protectedRequest<AiCreditCheckout>('POST', '/ai-credits/purchases', businessId, { packId }),

  /** Idempotent, and safe alongside the webhook: a session is credited once. */
  confirm: (businessId: string, sessionId: string): Promise<AiCreditPurchaseConfirmation> =>
    protectedRequest<AiCreditPurchaseConfirmation>(
      'POST',
      '/ai-credits/purchases/confirm',
      businessId,
      { sessionId }
    ),

  /** Purchases and grants, newest first. */
  purchases: async (
    businessId: string,
    query: AiCreditPurchasesQuery = {}
  ): Promise<{ data: AiCreditLot[]; meta: PaginationMeta }> => {
    const params = new URLSearchParams();
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));
    const qs = params.toString();
    const envelope = await protectedGet<AiCreditLot[]>(
      `/ai-credits/purchases${qs ? `?${qs}` : ''}`,
      businessId
    );
    return { data: envelope.data, meta: envelope.meta! };
  },
};

/** Ends the trial and charges now. Owner only; the plan turns active through the payment webhook. */
export const startSubscriptionNow = (businessId: string) =>
  protectedRequestWithMessage<null>('POST', '/subscription/start-now', businessId);
