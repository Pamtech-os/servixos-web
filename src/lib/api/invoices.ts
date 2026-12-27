import { protectedGet, protectedRequest } from './core';
import type { PaginationMeta } from '@/lib/pagination';

// ─── Types ────────────────────────────────────────────────────────────────────

export type InvoiceStatus = 'pending' | 'partial' | 'paid';

/** `job` is the one invoice a booked job gets; `deposit`/`balance` are jobs invoiced the old way. */
export type InvoicePurpose = 'job' | 'deposit' | 'balance';

export type ChargeValueType = 'percent' | 'fixed';

export interface ChargeDiscount {
  type: ChargeValueType;
  value: number;
}

/** A tax as the owner sends it: a catalogue code from the setup, or CUSTOM with a name. */
export interface TaxLineInput {
  code: string;
  /** Required for CUSTOM; ignored for catalogue codes. */
  name?: string;
  type: ChargeValueType;
  /** The percentage, or the set amount in major units. */
  value: number;
}

export interface TaxLine extends TaxLineInput {
  name: string;
  /** What the line adds, in major units; absent on a job, which is priced when invoiced. */
  amount?: number;
}

/**
 * Discount, delivery and taxes on top of a price. On an update an omitted field keeps its
 * value, `discount: null` removes the discount and `taxes: []` means no tax.
 */
export interface ChargesInput {
  discount?: ChargeDiscount | null;
  deliveryFee?: number;
  taxOnDelivery?: boolean;
  taxes?: TaxLineInput[];
}

export interface TaxType {
  code: string;
  name: string;
  note: string | null;
  /** Codes that can't be on the same invoice as this one. */
  excludes: string[];
}

/** GET/PATCH /invoices/setup: what the charges forms need. */
export interface InvoiceSetup {
  country: string | null;
  currency: string;
  taxTypes: TaxType[];
  /** Code for a tax the owner names themselves ("Other…"). */
  customTaxCode: string;
  taxDeliveryByDefault: boolean;
  maxTaxLines: number;
  minUpfrontFloorPercent: number;
  defaults: {
    minUpfrontPercent: number;
    /** False while the owner hasn't chosen one. */
    minUpfrontPercentSet: boolean;
    taxes: TaxLine[];
    taxOnDelivery: boolean;
  };
}

/** Owner only. Every field is optional; `taxes: []` clears the default taxes. */
export interface UpdateInvoiceSetupInput {
  minUpfrontPercent?: number;
  taxes?: TaxLineInput[];
  taxOnDelivery?: boolean;
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceClient {
  _id: string;
  email: string;
  name: string;
}

export interface Invoice {
  _id: string;
  businessId: string;
  clientId: InvoiceClient | string;
  jobId?: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  invoiceDate: string;
  dueDate?: string;
  lineItems: InvoiceLineItem[];
  /** Legacy single tax percentage; newer invoices list their taxes in `taxes`. */
  taxRate: number;
  /** Absent on invoices made before charges existed: show `taxRate` instead. */
  subtotal?: number;
  discount?: ChargeDiscount | null;
  discountAmount?: number;
  deliveryFee?: number;
  taxOnDelivery?: boolean;
  taxes?: TaxLine[];
  taxAmount?: number;
  totalAmount: number;
  /** Least share of the total the first payment must cover; absent means any amount. */
  minUpfrontPercent?: number;
  minUpfrontAmount?: number;
  /** Absent on invoices created by hand. */
  purpose?: InvoicePurpose;
  upfrontDueDate?: string;
  /** Set once the client was asked for the rest of a job invoice. */
  balanceRequestedAt?: string;
  amountPaid: number;
  pdfUrl?: string;
  sentAt?: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceStatistics {
  totalCollected: number;
  outstanding: number;
}

export interface InvoicesQuery {
  search?: string;
  clientId?: string;
  status?: InvoiceStatus;
  page?: number;
  limit?: number;
}

/** Never send amounts: the server works out the subtotal, discount, taxes and total. */
export interface CreateInvoiceInput extends ChargesInput {
  clientId: string;
  invoiceDate: string;
  dueDate?: string;
  lineItems: InvoiceLineItem[];
  jobId?: string;
  minUpfrontPercent?: number;
}

/** A job invoice refuses lineItems and charges: edit its job instead. */
export interface UpdateInvoiceInput extends ChargesInput {
  status?: InvoiceStatus;
  dueDate?: string;
  lineItems?: InvoiceLineItem[];
  minUpfrontPercent?: number;
}

/** The job invoice's upfront part is paid and the rest waits for the work to be done. */
export const isBalanceDueAfterWork = (invoice: Invoice): boolean =>
  invoice.purpose === 'job' &&
  !invoice.dueDate &&
  invoice.status !== 'paid' &&
  !invoice.balanceRequestedAt;

// ─── API ──────────────────────────────────────────────────────────────────────

export const invoices = {
  list: async (
    businessId: string,
    query: InvoicesQuery = {}
  ): Promise<{ data: Invoice[]; meta: PaginationMeta; statistics: InvoiceStatistics }> => {
    const params = new URLSearchParams();
    if (query.search) params.set('search', query.search);
    if (query.clientId) params.set('clientId', query.clientId);
    if (query.status) params.set('status', query.status);
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));

    const qs = params.toString();
    const path = `/invoices${qs ? `?${qs}` : ''}`;
    const envelope = await protectedGet<Invoice[]>(path, businessId);
    const stats = envelope.statistics as InvoiceStatistics | undefined;
    return {
      data: envelope.data,
      meta: envelope.meta!,
      statistics: stats ?? { totalCollected: 0, outstanding: 0 },
    };
  },

  /**
   * Every invoice of the client with a balance left (pending or partially paid),
   * oldest due first. Not paginated, so an open invoice is never cut off.
   */
  payable: async (businessId: string, clientId: string): Promise<Invoice[]> => {
    const qs = new URLSearchParams({ clientId }).toString();
    const envelope = await protectedGet<Invoice[]>(`/invoices/payable?${qs}`, businessId);
    return envelope.data;
  },

  get: async (businessId: string, id: string): Promise<Invoice> => {
    const envelope = await protectedGet<Invoice>(`/invoices/${id}`, businessId);
    return envelope.data;
  },

  getPdf: async (businessId: string, id: string): Promise<{ pdfUrl: string }> => {
    const envelope = await protectedGet<{ pdfUrl: string }>(`/invoices/${id}/pdf`, businessId);
    return envelope.data;
  },

  create: (businessId: string, input: CreateInvoiceInput): Promise<Invoice> =>
    protectedRequest<Invoice>('POST', '/invoices', businessId, input),

  update: (businessId: string, id: string, input: UpdateInvoiceInput): Promise<Invoice> =>
    protectedRequest<Invoice>('PATCH', `/invoices/${id}`, businessId, input),

  /** Also deletes every payment recorded against the invoice, in one transaction. */
  delete: (businessId: string, id: string): Promise<{ deletedPayments: number }> =>
    protectedRequest<{ deletedPayments: number }>('DELETE', `/invoices/${id}`, businessId),

  setup: async (businessId: string): Promise<InvoiceSetup> => {
    const envelope = await protectedGet<InvoiceSetup>('/invoices/setup', businessId);
    return envelope.data;
  },

  updateSetup: (businessId: string, input: UpdateInvoiceSetupInput): Promise<InvoiceSetup> =>
    protectedRequest<InvoiceSetup>('PATCH', '/invoices/setup', businessId, input),

  /** `queued` means accepted for delivery; `sentAt` appears on the invoice once the email is accepted. */
  send: (businessId: string, id: string): Promise<{ invoiceId: string; queued: boolean }> =>
    protectedRequest<{ invoiceId: string; queued: boolean }>('POST', `/invoices/${id}/send`, businessId),
};
