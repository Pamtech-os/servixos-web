import { protectedGet, protectedRequest } from './core';
import type { ChargeDiscount, ChargesInput, TaxLine } from './invoices';
import type { PaginationMeta } from '@/lib/pagination';

// ─── Job types ────────────────────────────────────────────────────────────────

export type JobStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface Job {
  _id: string;
  businessId: string;
  clientId: string;
  sourceRequestId?: string;
  title: string;
  description?: string;
  scheduledDate: string;
  location?: string;
  /** The service price, before discount, delivery and taxes. */
  price?: number;
  /** Absent on jobs made before charges existed, until charges are sent. */
  charges?: JobCharges;
  /** Price − discount + delivery + taxes. Absent without a price. */
  totalAmount?: number;
  /** Absent means the business default. */
  minUpfrontPercent?: number;
  notes?: string;
  status: JobStatus;
  startedAt?: string;
  completedAt?: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobCharges {
  discount?: ChargeDiscount | null;
  deliveryFee: number;
  taxOnDelivery: boolean;
  taxes: TaxLine[];
}

export interface JobsQuery {
  search?: string;
  clientId?: string;
  status?: JobStatus;
  page?: number;
  limit?: number;
}

export interface CreateJobInput {
  clientId: string;
  title: string;
  description?: string;
  scheduledDate: string;
  location?: string;
  price?: number;
  notes?: string;
  /** Omitted taxes start as the owner's defaults. */
  charges?: ChargesInput;
  minUpfrontPercent?: number;
}

/** Refused with PRICE_LOCKED_BY_CONTRACT once the contract is sent or signed. */
export interface UpdateJobInput {
  title?: string;
  description?: string;
  scheduledDate?: string;
  location?: string;
  price?: number;
  notes?: string;
  charges?: ChargesInput;
  minUpfrontPercent?: number;
}

export interface BulkDeleteResult {
  deletedCount: number;
}

// Drafting a contract waits on an AI call; the default 15 s request timeout aborted it while
// the server finished and saved the draft, so the user saw a failure for a contract that existed.
const CONTRACT_GENERATE_TIMEOUT_MS = 60_000;

// ─── Contract types ───────────────────────────────────────────────────────────

export type ContractStatus = 'draft' | 'sent' | 'signed' | 'cancelled';

export interface Contract {
  _id: string;
  businessId: string;
  jobId: string;
  clientId: string;
  title: string;
  html?: string;
  pdfUrl?: string;
  amount: number;
  expiresAt?: string;
  status: ContractStatus;
  sentAt?: string;
  signedAt?: string;
  signingUrl?: string;
  clientAppDeliveredAt?: string;
  /** In contract lists only: the client's name. */
  clientName?: string | null;
  /** Added by the business before sending; required to send. */
  businessSignature?: ContractSignature;
  /** Added by the client when they sign. */
  clientSignature?: ContractSignature;
  /** The money terms the server writes into the Payment Terms section. */
  terms?: ContractTerms;
  timezone: string;
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContractSignature {
  /** PNG or JPEG data URL. */
  image: string;
  fullName: string;
  /** YYYY-MM-DD, as the signer entered it. */
  date: string;
  signedAt: string;
}

export interface SignContractInput {
  signatureData: string;
  fullName: string;
  date: string;
}

export interface ContractTerms {
  /** The service price before charges. Null while the job has no price, as are the amounts. */
  price: number | null;
  discount?: ChargeDiscount | null;
  discountAmount?: number;
  deliveryFee?: number;
  taxOnDelivery?: boolean;
  taxes?: TaxLine[];
  taxAmount?: number;
  /** What the client pays in all; absent on older contracts, where it equals `price`. */
  total?: number | null;
  /** The least share of the total paid before work starts (the client may pay more). */
  depositPercent: number;
  /** The least first payment. */
  depositAmount: number | null;
  /** The most that can be left for after the work. */
  balanceAmount: number | null;
  currency: string;
}

/** Text and deposit can change only while the contract is a draft. */
export const isContractEditable = (status: ContractStatus): boolean => status === 'draft';

/** Sent and signed contracts fix the job's price; cancel one to change it. */
export const contractLocksPrice = (status: ContractStatus): boolean =>
  status === 'sent' || status === 'signed';

export interface ContractsQuery {
  clientId?: string;
  /** A job's own contracts, newest first (a redraft leaves the cancelled one behind). */
  jobId?: string;
  status?: ContractStatus;
  page?: number;
  limit?: number;
}

export interface CreateContractInput {
  clientId: string;
  jobId: string;
  name: string;
  amount: number;
  expiresAt?: string;
}

export interface UpdateContractInput {
  status?: ContractStatus;
  signedAt?: string;
  /** Draft only. */
  html?: string;
  /** Draft only: the least upfront share, a whole number from the platform floor to 100. */
  depositPercent?: number;
}

// ─── Workflow types ───────────────────────────────────────────────────────────

export type JobWorkflowStage =
  | 'needs_contract'
  | 'contract_draft'
  | 'awaiting_signature'
  | 'needs_invoice'
  | 'awaiting_payment'
  | 'ready_to_start'
  | 'notify_start'
  | 'in_progress'
  | 'needs_close_out'
  | 'awaiting_balance'
  | 'completed'
  | 'cancelled'
  | 'price_required';

export type JobWorkflowStepKey =
  | 'contract_generated'
  | 'contract_sent'
  | 'contract_signed'
  | 'invoice_sent'
  | 'deposit_paid'
  | 'job_started'
  | 'client_notified'
  | 'job_completed'
  | 'completion_notified'
  | 'balance_invoice_sent'
  | 'paid_in_full';

export interface JobWorkflowStep {
  key: JobWorkflowStepKey;
  done: boolean;
  at: string | null;
}

export interface JobWorkflow {
  jobId: string;
  stage: JobWorkflowStage;
  /** Server order is pipeline order. */
  steps: JobWorkflowStep[];
  /** False on plans without contracts: the steps go straight to the deposit invoice. */
  contractsEnabled?: boolean;
  /** The contract's deposit, else the platform default. */
  depositPercent?: number;
  contractId: string | null;
  invoiceId: string | null;
  price: number | null;
  depositRequired: number | null;
  paidTotal: number;
}

// ─── Jobs API ─────────────────────────────────────────────────────────────────

/** What POST /jobs/:id/contract/generate returns; load the contract itself by `contractId`. */
export interface GeneratedContract {
  contractId: string;
  pdfUrl: string | null;
  html: string | null;
}

export const jobs = {
  list: async (
    businessId: string,
    query: JobsQuery = {}
  ): Promise<{ data: Job[]; meta: PaginationMeta }> => {
    const params = new URLSearchParams();
    if (query.search) params.set('search', query.search);
    if (query.clientId) params.set('clientId', query.clientId);
    if (query.status) params.set('status', query.status);
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));

    const qs = params.toString();
    const path = `/jobs${qs ? `?${qs}` : ''}`;
    const envelope = await protectedGet<Job[]>(path, businessId);
    return { data: envelope.data, meta: envelope.meta! };
  },

  get: async (businessId: string, id: string): Promise<Job> => {
    const envelope = await protectedGet<Job>(`/jobs/${id}`, businessId);
    return envelope.data;
  },

  create: (businessId: string, input: CreateJobInput): Promise<Job> =>
    protectedRequest<Job>('POST', '/jobs', businessId, input),

  update: (businessId: string, id: string, input: UpdateJobInput): Promise<Job> =>
    protectedRequest<Job>('PATCH', `/jobs/${id}`, businessId, input),

  start: (businessId: string, id: string): Promise<Job> =>
    protectedRequest<Job>('PATCH', `/jobs/${id}/start`, businessId),

  complete: (businessId: string, id: string): Promise<Job> =>
    protectedRequest<Job>('PATCH', `/jobs/${id}/complete`, businessId),

  delete: (businessId: string, id: string): Promise<null> =>
    protectedRequest<null>('DELETE', `/jobs/${id}`, businessId),

  bulkDelete: (businessId: string, ids: string[]): Promise<BulkDeleteResult> =>
    protectedRequest<BulkDeleteResult>('DELETE', '/jobs', businessId, { ids }),

  workflow: async (businessId: string, id: string): Promise<JobWorkflow> => {
    const envelope = await protectedGet<JobWorkflow>(`/jobs/${id}/workflow`, businessId);
    return envelope.data;
  },

  /**
   * Emails the job's contract with a signing link; the contract is marked sent only once the
   * mail provider accepts it.
   */
  sendContract: (businessId: string, jobId: string): Promise<{ queued: boolean }> =>
    protectedRequest<{ queued: boolean }>('POST', `/jobs/${jobId}/contract/send`, businessId),

  /** Drafts a new contract for the job; keeps the deposit percent of an existing draft. */
  /** Drafts the job's full contract (AI clauses, parties, service, payment and signatures). */
  generateContract: (businessId: string, jobId: string): Promise<GeneratedContract> =>
    protectedRequest<GeneratedContract>('POST', `/jobs/${jobId}/contract/generate`, businessId, undefined, {
      timeoutMs: CONTRACT_GENERATE_TIMEOUT_MS,
    }),
};

// ─── Contracts API ────────────────────────────────────────────────────────────

export const contracts = {
  list: async (
    businessId: string,
    query: ContractsQuery = {}
  ): Promise<{ data: Contract[]; meta: PaginationMeta }> => {
    const params = new URLSearchParams();
    if (query.clientId) params.set('clientId', query.clientId);
    if (query.jobId) params.set('jobId', query.jobId);
    if (query.status) params.set('status', query.status);
    if (query.page != null) params.set('page', String(query.page));
    if (query.limit != null) params.set('limit', String(query.limit));

    const qs = params.toString();
    const path = `/contracts${qs ? `?${qs}` : ''}`;
    const envelope = await protectedGet<Contract[]>(path, businessId);
    return { data: envelope.data, meta: envelope.meta! };
  },

  get: async (businessId: string, id: string): Promise<Contract> => {
    const envelope = await protectedGet<Contract>(`/contracts/${id}`, businessId);
    return envelope.data;
  },

  create: (businessId: string, input: CreateContractInput): Promise<Contract> =>
    protectedRequest<Contract>('POST', '/contracts', businessId, input),

  update: (businessId: string, id: string, input: UpdateContractInput): Promise<Contract> =>
    protectedRequest<Contract>('PATCH', `/contracts/${id}`, businessId, input),

  delete: (businessId: string, id: string): Promise<null> =>
    protectedRequest<null>('DELETE', `/contracts/${id}`, businessId),

  /** Adds the business's signature to a draft; every send route refuses an unsigned one. */
  signAsBusiness: (businessId: string, id: string, input: SignContractInput): Promise<Contract> =>
    protectedRequest<Contract>('POST', `/contracts/${id}/business-signature`, businessId, input),

  getPdf: async (businessId: string, id: string): Promise<{ url: string }> => {
    const envelope = await protectedGet<{ url: string }>(`/contracts/${id}/pdf`, businessId);
    return envelope.data;
  },

  // No `send`: POST /contracts/:id/send marks the contract sent before emailing and its email
  // has no signing link. Use `jobs.sendContract` or the AI panel's review card instead.
};
