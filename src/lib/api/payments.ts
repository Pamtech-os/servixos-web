import { protectedGet, protectedRequest } from './core';
import type { PaginationMeta } from '@/lib/pagination';

// ─── Types ────────────────────────────────────────────────────────────────────

export type PaymentMode = 'cash' | 'bank_transfer' | 'credit_card' | 'cheque' | 'mobile_money';
/** Set by the server; every record is `recorded`. Paid/partial lives on the invoice. */
export type PaymentStatus = 'recorded';
/** Older records have no source; treat a missing value as manual. */
export type PaymentSource = 'manual' | 'online';

export interface Payment {
  _id: string;
  businessId: string;
  invoiceId?: {
    _id: string;
    invoiceNumber: string;
  };
  clientId?: string;
  paymentDate: string;
  paymentMode: PaymentMode;
  amount: number;
  status: PaymentStatus;
  /** `online` payments came through Stripe and can't be deleted. */
  source?: PaymentSource;
  /** Given back through Stripe, in major units; refunds happen in Stripe, not here. */
  refundedAmount?: number;
  /** Taken back after a lost chargeback, in major units. */
  disputeLostAmount?: number;
  /** Absent when never disputed. */
  disputeStatus?: 'open' | 'won' | 'lost';
  notes?: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentStatistics {
  /** Invoiced amount before tax. */
  totalIncome: number;
  totalTax: number;
  received: number;
  pending: number;
  overdue: number;
  outstanding: number;
}

export interface PaymentsQuery {
  search?: string;
  paymentMode?: PaymentMode;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface CreatePaymentInput {
  invoiceId: string;
  clientId: string;
  paymentDate: string;
  paymentMode: PaymentMode;
  amount: number;
  notes?: string;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const payments = {
  list: async (
    businessId: string,
    query: PaymentsQuery = {}
  ): Promise<{ data: Payment[]; meta: PaginationMeta; statistics: PaymentStatistics }> => {
    const params = new URLSearchParams();
    if (query.search) params.set('search', query.search);
    if (query.paymentMode) params.set('paymentMode', query.paymentMode);
    if (query.dateFrom) params.set('dateFrom', query.dateFrom);
    if (query.dateTo) params.set('dateTo', query.dateTo);
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));

    const qs = params.toString();
    const path = `/payments${qs ? `?${qs}` : ''}`;
    const envelope = await protectedGet<Payment[]>(path, businessId);
    const stats = envelope.statistics as PaymentStatistics | undefined;
    return {
      data: envelope.data,
      meta: envelope.meta!,
      statistics: stats ?? { totalIncome: 0, totalTax: 0, received: 0, pending: 0, overdue: 0, outstanding: 0 },
    };
  },

  get: async (businessId: string, id: string): Promise<Payment> => {
    const envelope = await protectedGet<Payment>(`/payments/${id}`, businessId);
    return envelope.data;
  },

  create: (businessId: string, input: CreatePaymentInput): Promise<Payment> =>
    protectedRequest<Payment>('POST', '/payments', businessId, input),

  delete: (businessId: string, id: string): Promise<null> =>
    protectedRequest<null>('DELETE', `/payments/${id}`, businessId),
};
