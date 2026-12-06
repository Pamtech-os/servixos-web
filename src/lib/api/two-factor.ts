import { protectedGet, protectedRequest, publicCall } from './core';
import type { SessionData } from './auth';

// ─── Types ────────────────────────────────────────────────────────────────────

export type TwoFactorMethod = 'totp' | 'recovery_code';

/** What login returns instead of a session when the account has 2FA on. No cookies are set. */
export interface TwoFactorChallenge {
  twoFactorRequired: true;
  /** Keep in memory only; single use, valid for `expiresIn` seconds. */
  challengeToken: string;
  expiresIn: number;
  methods: TwoFactorMethod[];
}

export type LoginResult = SessionData | TwoFactorChallenge;

export function isTwoFactorChallenge(result: LoginResult): result is TwoFactorChallenge {
  return (result as Partial<TwoFactorChallenge>).twoFactorRequired === true;
}

export interface TwoFactorVerifyInput {
  challengeToken: string;
  /** 6-digit app code or a recovery code (ABCDE-FGHJK). */
  code: string;
}

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesRemaining: number;
}

export interface TwoFactorSetup {
  manualEntryKey: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
  expiresIn: number;
}

export interface TwoFactorRecoveryCodes {
  recoveryCodes: string[];
}

export interface TwoFactorDisableInput {
  password: string;
  code: string;
}

// Exact server messages the UI branches on.
export const TWO_FACTOR_MESSAGES = {
  invalidCode: 'Invalid verification code',
  incorrectPassword: 'Incorrect password',
  setupExpired: 'No setup in progress or it has expired; start the setup again',
  notEnabled: 'Two-factor authentication is not enabled',
  alreadyEnabled: 'Two-factor authentication is already enabled',
  accountNotFound: 'Account not found',
} as const;

export const LOW_RECOVERY_CODES_THRESHOLD = 3;

// ─── API ──────────────────────────────────────────────────────────────────────

const BASE = '/auth/2fa';

export const twoFactor = {
  /** 401 for a wrong code (retry) or an expired challenge (back to password); 429 when locked. */
  verify: (input: TwoFactorVerifyInput) => publicCall<SessionData>(`${BASE}/verify`, input),

  status: async (businessId: string): Promise<TwoFactorStatus> => {
    const envelope = await protectedGet<TwoFactorStatus>(BASE, businessId);
    return envelope.data;
  },

  setup: (businessId: string, password: string) =>
    protectedRequest<TwoFactorSetup>('POST', `${BASE}/setup`, businessId, { password }),

  enable: (businessId: string, code: string) =>
    protectedRequest<TwoFactorRecoveryCodes>('POST', `${BASE}/enable`, businessId, { code }),

  disable: (businessId: string, input: TwoFactorDisableInput) =>
    protectedRequest<null>('POST', `${BASE}/disable`, businessId, input),

  regenerateRecoveryCodes: (businessId: string, code: string) =>
    protectedRequest<TwoFactorRecoveryCodes>(
      'POST',
      `${BASE}/recovery-codes`,
      businessId,
      { code }
    ),
};
