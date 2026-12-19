import { protectedGet, protectedRequest } from './core';

// ─── Types ────────────────────────────────────────────────────────────────────

export type OnlinePaymentsStatus = 'not_connected' | 'pending' | 'restricted' | 'active';

export interface OnlinePaymentsAccount {
  /** Null when the business's country has no gateway yet. */
  provider: 'stripe' | null;
  /** False for countries without a gateway (NG, GH, OM). */
  supported: boolean;
  /** Only businesses without a gateway (NG, GH, OM) record payments by hand; elsewhere the API refuses. */
  manualPayments: boolean;
  status: OnlinePaymentsStatus;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  /** Null until connected. */
  dashboardUrl: string | null;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const onlinePayments = {
  /** Needs payments.view. While onboarding is unfinished the API re-asks Stripe on every call. */
  status: async (businessId: string): Promise<OnlinePaymentsAccount> => {
    const envelope = await protectedGet<OnlinePaymentsAccount>('/online-payments', businessId);
    return envelope.data;
  },

  /** Owner only. The link works once and expires within minutes: request it on click, never store it. */
  connect: (businessId: string) =>
    protectedRequest<{ url: string }>('POST', '/online-payments/connect', businessId),
};
