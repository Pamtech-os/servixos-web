import { protectedGet, protectedRequest, protectedRequestWithMessage, publicGet } from './core';
import type { PaginationMeta } from '@/lib/pagination';
import type { PlanLimitResource } from '@/common/network/http-client';

// ─── Types ────────────────────────────────────────────────────────────────────

export type SubscriptionStatus =
  | 'incomplete'
  | 'trialing'
  | 'active'
  | 'grace_period'
  | 'locked'
  | 'canceled';
export type BillingInterval = 'monthly' | 'yearly';

const PLAN_ORDER: Record<string, number> = { starter: 0, growth: 1, pro: 2 };

export function planOrder(slug: string): number {
  return PLAN_ORDER[slug] ?? 99;
}

export function isPlanAtLeast(currentSlug: string | undefined, requiredSlug: string): boolean {
  if (!currentSlug) return false;
  return planOrder(currentSlug) >= planOrder(requiredSlug);
}

export interface SubscriptionPlanLimits {
  maxClients: number;
  maxJobsPerMonth: number;
  maxInvoicesPerMonth: number;
  maxEmployees: number;
  maxAiSuggestions: number;
  activityLogDays: number;
  /** Included AI credits a month. Older API responses omit it. */
  aiCreditsPerMonth?: number;
}

export interface SubscriptionPlan {
  slug: string;
  name: string;
  description: string;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  features: string[];
  limits: SubscriptionPlanLimits;
  isPopular: boolean;
  displayOrder: number;
}

export interface BusinessSubscription {
  plan: string;
  status: SubscriptionStatus;
  features: string[];
  billingInterval: BillingInterval;
  hasPaymentMethod: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  /** True while a cancellation is scheduled; status stays unchanged until it takes effect. */
  cancelAtPeriodEnd: boolean;
  /** When access ends (ISO). Null when nothing is scheduled. */
  cancelAt: string | null;
  gracePeriodEndsAt: string | null;
  pendingAmountDue: number | null;
  pendingCurrency: string | null;
  pendingStripeInvoiceId: string | null;
  /** Lower plan a downgrade will switch to at `scheduledChangeAt`. Null when nothing is scheduled. */
  scheduledPlan?: string | null;
  scheduledChangeAt?: string | null;
}

export interface BusinessProfile {
  id: string;
  name: string;
  subdomain: string;
  email: string;
  country?: string | null;
  /** IANA timezone the business operates in, e.g. "Africa/Lagos". */
  timezone?: string;
  /** ISO 4217 code the business trades in (from its country), e.g. "NGN". */
  currency?: string;
  subscription: BusinessSubscription;
}

export interface SubscribeInput {
  plan: string;
  billingInterval: BillingInterval;
  paymentMethodId: string;
  acceptTerms: true;
  /** The termsVersion from the trial quote the user actually saw. */
  termsVersion: string;
}

export interface SubscribeResult {
  trialEndsAt: string;
  firstChargeAt: string;
}

export interface TrialQuote {
  plan: string;
  planName: string;
  billingInterval: BillingInterval;
  /** Minor units (pence, cents, kobo). Display `formattedAmount` instead. */
  amount: number;
  currency: string;
  formattedAmount: string;
  trialDays: number;
  trialEndsAt: string;
  firstChargeAt: string;
  taxMode: 'none' | 'exclusive' | 'inclusive';
  terms: {
    trial: string;
    cancellation: string;
    reminder: string;
    tax: string;
  };
  termsVersion: string;
}

export interface UpgradePlanInput {
  plan: string;
  billingInterval: BillingInterval;
}

export interface DowngradePlanResult {
  plan: string;
  previousPlan: string;
  billingInterval: BillingInterval;
  /** True during a trial: the plan already changed. False: scheduled for `effectiveAt`. */
  immediate: boolean;
  effectiveAt: string;
  lostFeatures: string[];
}

export interface CancelSubscriptionResult {
  cancelAt: string | null;
}

export interface SetupIntentData {
  clientSecret: string;
}

export interface PayNowData {
  clientSecret: string;
  invoiceId: string;
  amountDue: number;
  currency: string;
}

export type SubscriptionTransactionType =
  | 'trial_start'
  | 'subscription_created'
  | 'payment_succeeded'
  | 'payment_failed'
  | 'plan_upgraded'
  | 'plan_downgraded'
  | 'downgrade_reversed'
  | 'canceled'
  | 'cancellation_reversed'
  | 'account_locked'
  | 'account_restored';

export type SubscriptionTransactionStatus = 'pending' | 'success' | 'failed';

export interface SubscriptionTransaction {
  _id: string;
  type: SubscriptionTransactionType;
  status: SubscriptionTransactionStatus;
  plan: string;
  billingInterval: BillingInterval;
  amountUsd: number;
  currency: string;
  stripeInvoiceId: string;
  createdAt: string;
}

export interface PlanResourceUsage {
  resource: PlanLimitResource;
  /** Null when the plan has no cap. */
  limit: number | null;
  used: number;
  /** Null when the plan has no cap. */
  remaining: number | null;
  period: 'month' | 'total';
  /** When a monthly count starts again (ISO, UTC); null for totals. */
  resetsAt: string | null;
  /** The cheapest plan with a higher cap; null when there is none. */
  upgradePlan: string | null;
}

export interface PlanUsage {
  plan: string;
  periodStart: string;
  periodEnd: string;
  usage: Record<PlanLimitResource, PlanResourceUsage>;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const subscription = {
  plans: () => publicGet<SubscriptionPlan[]>('/subscription/plans'),

  me: async (businessId: string): Promise<BusinessProfile> => {
    const envelope = await protectedGet<BusinessProfile>('/me', businessId);
    return envelope.data;
  },

  /** Every cap, what is used and when it resets. Any team member can read it. */
  usage: async (businessId: string): Promise<PlanUsage> => {
    const envelope = await protectedGet<PlanUsage>('/subscription/usage', businessId);
    return envelope.data;
  },

  setupIntent: (businessId: string): Promise<SetupIntentData> =>
    protectedRequest<SetupIntentData>('POST', '/subscription/setup-intent', businessId),

  trialQuote: async (
    businessId: string,
    query: { plan: string; billingInterval: BillingInterval }
  ): Promise<TrialQuote> => {
    const params = new URLSearchParams(query);
    const envelope = await protectedGet<TrialQuote>(
      `/subscription/trial-quote?${params.toString()}`,
      businessId
    );
    return envelope.data;
  },

  subscribe: (businessId: string, input: SubscribeInput): Promise<SubscribeResult> =>
    protectedRequest<SubscribeResult>('POST', '/subscription/subscribe', businessId, input),

  upgrade: (businessId: string, input: UpgradePlanInput): Promise<null> =>
    protectedRequest<null>('POST', '/subscription/upgrade', businessId, input),

  /** Moves to a lower plan: at period end on a paid plan, immediately during a trial. */
  downgrade: (businessId: string, plan: string) =>
    protectedRequestWithMessage<DowngradePlanResult>('POST', '/subscription/downgrade', businessId, {
      plan,
    }),

  /** Cancels a scheduled downgrade so the current plan renews at its own price. */
  undoDowngrade: (businessId: string) =>
    protectedRequestWithMessage<null>('POST', '/subscription/downgrade/undo', businessId),

  cancel: (businessId: string): Promise<CancelSubscriptionResult> =>
    protectedRequest<CancelSubscriptionResult>('POST', '/subscription/cancel', businessId),

  /** Undoes a scheduled cancellation before it takes effect. */
  resume: (businessId: string): Promise<null> =>
    protectedRequest<null>('POST', '/subscription/resume', businessId),

  payNow: (businessId: string): Promise<PayNowData> =>
    protectedRequest<PayNowData>('POST', '/subscription/pay-now', businessId),

  transactions: async (
    businessId: string,
    query: { page?: number; limit?: number } = {}
  ): Promise<{ data: SubscriptionTransaction[]; meta: PaginationMeta }> => {
    const params = new URLSearchParams();
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));
    const qs = params.toString();
    const path = `/subscription/transactions${qs ? `?${qs}` : ''}`;
    const envelope = await protectedGet<SubscriptionTransaction[]>(path, businessId);
    return { data: envelope.data, meta: envelope.meta! };
  },
};
