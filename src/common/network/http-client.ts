export class NetworkOfflineError extends Error {
  constructor(message = 'You appear to be offline. Please check your internet connection.') {
    super(message);
    this.name = 'NetworkOfflineError';
  }
}

export class RequestTimeoutError extends Error {
  constructor(message = 'The request timed out. Please try again.') {
    super(message);
    this.name = 'RequestTimeoutError';
  }
}

export class HttpError extends Error {
  status: number;
  statusText: string;
  body: unknown;

  constructor(status: number, statusText: string, message?: string, body?: unknown) {
    super(message ?? `Request failed with status ${status}`);
    this.name = 'HttpError';
    this.status = status;
    this.statusText = statusText;
    this.body = body;
  }

  /**
   * The server's message in English, whatever language the user reads. Branch
   * on this, never on `message`, which is shown to the user and translated.
   */
  get englishMessage(): string {
    const english = (this.body as { englishMessage?: unknown } | null | undefined)?.englishMessage;
    return typeof english === 'string' ? english : this.message;
  }
}

/** The English server message of an error, for matching against known texts. */
export function getApiErrorEnglish(error: unknown): string {
  return error instanceof HttpError ? error.englishMessage : getApiErrorMessage(error);
}

function extractApiMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;

  const record = payload as Record<string, unknown>;
  const direct = record.message;
  if (typeof direct === 'string' && direct.trim()) return direct;

  // Some 403s (e.g. SUBSCRIPTION_REQUIRED) nest a structured object under `message`.
  if (direct && typeof direct === 'object') {
    const nestedMessage = (direct as Record<string, unknown>).message;
    if (typeof nestedMessage === 'string' && nestedMessage.trim()) return nestedMessage;
  }

  const nestedError = record.error;
  if (typeof nestedError === 'string' && nestedError.trim()) return nestedError;
  if (nestedError && typeof nestedError === 'object') {
    const nestedRecord = nestedError as Record<string, unknown>;
    if (typeof nestedRecord.message === 'string' && nestedRecord.message.trim()) {
      return nestedRecord.message;
    }
  }

  const errors = record.errors;
  if (Array.isArray(errors) && errors.length > 0) {
    const first = errors[0];
    if (typeof first === 'string' && first.trim()) return first;
    if (first && typeof first === 'object') {
      const firstRecord = first as Record<string, unknown>;
      if (typeof firstRecord.message === 'string' && firstRecord.message.trim()) {
        return firstRecord.message;
      }
    }
  }

  return undefined;
}

export function getApiErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  if (error instanceof HttpError) {
    if (error.message && !error.message.startsWith('Request failed with status')) {
      return error.message;
    }
    return fallback;
  }

  if (error instanceof Error && error.message.trim()) return error.message;
  if (typeof error === 'string' && error.trim()) return error;

  if (error && typeof error === 'object') {
    const message = extractApiMessage(error);
    if (message) return message;
  }

  return fallback;
}

export type ApiErrorCode =
  | 'ACCOUNT_SUSPENDED'
  | 'AI_CREDITS_EXHAUSTED'
  | 'APP_UNAVAILABLE'
  | 'BOOKINGS_UNAVAILABLE'
  | 'CLOCK_IN_REQUIRED'
  | 'MODULE_DISABLED'
  | 'ONBOARDING_INCOMPLETE'
  | 'PASSWORD_EXPIRED'
  | 'PAYMENT_METHOD_REQUIRED'
  | 'PLAN_LIMIT_REACHED'
  | 'SETUP_NOT_APPROVED'
  | 'SUBSCRIPTION_REQUIRED';

/** Reads the machine-readable `code` from an API error. Branch on this, never on message text. */
export function getApiErrorCode(error: unknown): ApiErrorCode | null {
  if (!(error instanceof HttpError) || !error.body || typeof error.body !== 'object') return null;
  const record = error.body as Record<string, unknown>;
  if (typeof record.code === 'string') return record.code as ApiErrorCode;
  // Legacy shape: SUBSCRIPTION_REQUIRED nested its code under `message`.
  const nested = record.message;
  if (nested && typeof nested === 'object') {
    const code = (nested as Record<string, unknown>).code;
    if (typeof code === 'string') return code as ApiErrorCode;
  }
  return null;
}

export function getApiErrorDetails<T = Record<string, unknown>>(error: unknown): T | null {
  if (!(error instanceof HttpError) || !error.body || typeof error.body !== 'object') return null;
  const details = (error.body as Record<string, unknown>).details;
  return details && typeof details === 'object' ? (details as T) : null;
}

export interface AiCreditsExhaustedInfo {
  /** When the period's credits reset (ISO, UTC). */
  resetsAt: string | null;
  /** Whether the owner can buy a pack right now. */
  canPurchase: boolean;
  /** Already translated for the reader. */
  message: string;
}

/** The 402 a charged AI route returns once the business's credits are used up; null otherwise. */
export function getAiCreditsExhaustedInfo(error: unknown): AiCreditsExhaustedInfo | null {
  if (!(error instanceof HttpError) || error.status !== 402) return null;
  if (getApiErrorCode(error) !== 'AI_CREDITS_EXHAUSTED') return null;
  const details = getApiErrorDetails<{ resetsAt?: unknown; canPurchase?: unknown }>(error);
  return {
    resetsAt: typeof details?.resetsAt === 'string' ? details.resetsAt : null,
    canPurchase: details?.canPurchase === true,
    message: error.message,
  };
}

/**
 * True when an AI action was refused for lack of credits. The app-wide handler already told
 * the user, so callers stop their spinner and skip their own error message.
 */
export const isAiCreditsExhausted = (error: unknown): boolean =>
  getAiCreditsExhaustedInfo(error) !== null;

export type PlanLimitResource = 'clients' | 'jobs' | 'invoices' | 'employees';

export interface PlanLimitInfo {
  resource: PlanLimitResource;
  limit: number;
  used: number;
  period: 'month' | 'total';
  /** When a monthly count starts again (ISO, UTC); null for totals. */
  resetsAt: string | null;
  currentPlan: string;
  /** Null when no higher plan has a bigger cap: show the message without an upgrade button. */
  requiredPlan: string | null;
  upgradeUrl: string;
  /** Already translated for the reader. */
  message: string;
}

/** The 403 a create returns once the plan's cap for that resource is used up; null otherwise. */
export function getPlanLimitInfo(error: unknown): PlanLimitInfo | null {
  if (!(error instanceof HttpError) || error.status !== 403) return null;
  if (getApiErrorCode(error) !== 'PLAN_LIMIT_REACHED') return null;
  const d = getApiErrorDetails(error) ?? {};
  const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const num = (v: unknown) => (typeof v === 'number' ? v : 0);
  return {
    resource: (str(d.resource) ?? 'jobs') as PlanLimitResource,
    limit: num(d.limit),
    used: num(d.used),
    period: d.period === 'month' ? 'month' : 'total',
    resetsAt: str(d.resetsAt),
    currentPlan: str(d.currentPlan) ?? '',
    requiredPlan: str(d.requiredPlan),
    upgradeUrl: str(d.upgradeUrl) ?? '/settings?tab=subscription',
    message: error.message,
  };
}

/**
 * True when a create was refused by the plan's cap. The app-wide dialog already explains it,
 * so callers stop their spinner and skip their own error message.
 */
export const isPlanLimitReached = (error: unknown): boolean => getPlanLimitInfo(error) !== null;

export interface SubscriptionRequiredInfo {
  /** The gated feature key, e.g. "ai.advisor". */
  feature: string;
  currentPlan: string;
  requiredPlan: string;
  upgradeUrl: string;
  message: string;
}

export function getSubscriptionRequiredInfo(error: unknown): SubscriptionRequiredInfo | null {
  if (!(error instanceof HttpError) || error.status !== 403) return null;
  if (getApiErrorCode(error) !== 'SUBSCRIPTION_REQUIRED') return null;

  const body = error.body as Record<string, unknown>;
  // The plan fields arrive in `details`; older APIs nested them under `message`.
  const legacy = body.message && typeof body.message === 'object' ? body.message : null;
  const info = (legacy ?? getApiErrorDetails(error) ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');

  return {
    feature: str(info.feature),
    currentPlan: str(info.currentPlan),
    requiredPlan: str(info.requiredPlan),
    upgradeUrl: str(info.upgradeUrl),
    message: str(info.message) || error.message,
  };
}

type JsonRequestOptions = {
  timeoutMs?: number;
};

export async function fetchJson<T>(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: JsonRequestOptions = {}
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new NetworkOfflineError();
  }

  const timeoutMs = options.timeoutMs ?? 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(input, {
      ...init,
      signal: controller.signal,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'x-channel': 'web',
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      let apiMessage: string | undefined;
      let body: unknown;
      try {
        body = (await response.json()) as unknown;
        apiMessage = extractApiMessage(body);
      } catch {
        // response body wasn't JSON — fall back to generic message
      }
      throw new HttpError(response.status, response.statusText, apiMessage, body);
    }

    return (await response.json()) as T;
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw new RequestTimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
