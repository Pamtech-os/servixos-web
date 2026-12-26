import type { Language } from '@/i18n/languages';
import {
  protectedGet,
  protectedRequest,
  publicCall,
  publicGet,
  requestEnvelope,
  sessionGet,
  sessionRequest,
} from './core';
import type { LoginResult } from './two-factor';

// ─── Shared types ─────────────────────────────────────────────────────────────

export type OnboardingStage =
  | 'registered'
  | 'email_verified'
  | 'pin_set'
  | 'business_created'
  | 'payment_method_added'
  | 'complete';

export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** null while the owner holds an onboarding session (no business yet). */
  businessId: string | null;
  mustChangePassword?: boolean;
  subdomain?: string;
  onboardingStage?: OnboardingStage;
}

/** GET /auth/me: the signed-in user's role and current permissions, read fresh from the server. */
export interface Me {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  businessId: string;
  userRole: 'owner' | 'employee' | 'staff';
  isOwner: boolean;
  role: { id: string; name: string } | null;
  permissions: string[];
  /** The account's chosen language; the app switches to it on sign-in. */
  language: Language;
  passwordAge: PasswordAge;
}

/** Monthly password update: `due` prompts (can be put off), `expired` requires the update. */
export interface PasswordAge {
  status: 'ok' | 'due' | 'expired';
  changedAt: string;
  dueAt: string;
  forceAt: string;
  /** Set while "remind me later" is in effect. */
  snoozedUntil: string | null;
}

export interface SessionData {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export interface BusinessCategory {
  _id: string;
  name: string;
  slug: string;
}

// ─── Onboarding input types ───────────────────────────────────────────────────

export interface CreateAccountInput {
  firstName: string;
  lastName: string;
  email: string;
  /** A code from GET /countries; NG, GH and OM are closed to new businesses. */
  country: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export interface VerifyEmailInput {
  email: string;
  otp: string;
}

export interface SetPinInput {
  pin: string;
  confirmPin: string;
}

export type OnboardingNextStep =
  'verify_email' | 'set_pin' | 'business_discovery' | 'payment_method' | 'dashboard';

export interface OnboardingStatus {
  stage: OnboardingStage;
  nextStep: OnboardingNextStep;
  firstName: string;
  email: string;
  country: string;
  hasPin: boolean;
  businessId: string | null;
}

export interface CreateBusinessInput {
  businessName: string;
  businessCategory: string;
  businessDescription: string;
  colorPrimary?: string;
  colorSecondary?: string;
  font?: string;
  services?: string[];
  timezone: string;
  /** Optional; a bad code fails the whole call with a 400 and no business is created. */
  referralCode?: string;
}

// ─── Auth input types ─────────────────────────────────────────────────────────

export interface LoginInput {
  email: string;
  password: string;
}

export interface VerifyResetOtpInput {
  email: string;
  otp: string;
}

export interface ResetPasswordInput {
  /** Single-use token from `verifyResetOtp`, valid for 10 minutes. */
  resetToken: string;
  newPassword: string;
}

export interface CompleteSetupInput {
  newPassword: string;
  confirmPassword: string;
  pin: string;
  confirmPin: string;
}

// ─── Onboarding API ───────────────────────────────────────────────────────────

export const onboarding = {
  createAccount: (input: CreateAccountInput) => publicCall<null>('/auth/onboarding/account', input),

  /** Signs the user in with an onboarding session (cookies set on web). */
  verifyEmail: (input: VerifyEmailInput) =>
    publicCall<SessionData>('/auth/onboarding/verify-email', input),

  resendOtp: (email: string) => publicCall<null>('/auth/onboarding/resend-otp', { email }),

  setPin: (input: SetPinInput) => sessionRequest<null>('POST', '/auth/onboarding/set-pin', input),

  status: () => sessionGet<OnboardingStatus>('/auth/onboarding/status'),

  /** Legacy form-based setup; the AI flow uses `onboardingWorkspace.approve` instead. */
  createBusiness: (input: CreateBusinessInput) =>
    sessionRequest<SessionData>('POST', '/auth/onboarding/business', input),
};

// ─── Auth API ─────────────────────────────────────────────────────────────────

export interface ResetPinInput {
  otp: string;
  pin: string;
  confirmPin: string;
}

export const auth = {
  /** Returns a 2FA challenge instead of a session when the account has 2FA on. */
  login: (input: LoginInput) => publicCall<LoginResult>('/auth/login', input),

  verifyPin: async (pin: string): Promise<void> => {
    await requestEnvelope<{ accessToken: string }>({
      method: 'POST',
      path: '/auth/verify-pin',
      body: { pin },
      // access_token cookie is sent automatically; proxy makes this same-origin
    });
  },

  /** Emails a PIN reset code. Works at the sign-in PIN step and inside the app. */
  forgotPin: async (): Promise<string> => {
    const envelope = await requestEnvelope<null>({
      method: 'POST',
      path: '/auth/pin/forgot',
      body: {},
    });
    return envelope.message;
  },

  /**
   * Saves a new PIN with the emailed code. Inside the app the server ends every
   * session and clears the cookies (`signedOut: true`); the user signs in again.
   */
  resetPin: async (input: ResetPinInput): Promise<{ signedOut: boolean; message: string }> => {
    const envelope = await requestEnvelope<{ signedOut: boolean }>({
      method: 'POST',
      path: '/auth/pin/reset',
      body: input,
    });
    return { signedOut: envelope.data?.signedOut ?? false, message: envelope.message };
  },

  completeSetup: async (input: CompleteSetupInput): Promise<void> => {
    await requestEnvelope<{ accessToken: string }>({
      method: 'POST',
      path: '/auth/complete-setup',
      body: input,
      // access_token cookie is sent automatically; proxy makes this same-origin
    });
  },

  /** 401 when the account was deactivated or removed from the business. */
  me: async (businessId: string): Promise<Me> => {
    const envelope = await protectedGet<Me>('/auth/me', businessId);
    return envelope.data;
  },

  /** "Remind me later" on a due password update; hides it for a day, never past `forceAt`. */
  snoozePasswordReminder: (businessId: string): Promise<PasswordAge> =>
    protectedRequest<PasswordAge>('POST', '/auth/password-reminder/snooze', businessId, {}),

  refresh: (): Promise<void> =>
    requestEnvelope<{ accessToken: string }>({
      method: 'POST',
      path: '/auth/refresh',
      body: {},
      // refresh_token cookie is sent and rotated automatically
    }).then(() => {}),

  logout: (): void => {
    void requestEnvelope<null>({
      method: 'POST',
      path: '/auth/logout',
      body: {},
      // refresh_token cookie is sent automatically; server clears both cookies
    }).catch(() => {});
  },

  forgotPassword: async (email: string): Promise<string> => {
    const envelope = await requestEnvelope<null>({
      method: 'POST',
      path: '/auth/forgot-password',
      body: { email },
    });
    return envelope.message;
  },

  /** 400 for a wrong, expired or cancelled code (cancelled after 5 wrong tries); 429 past 5 req/min. */
  verifyResetOtp: (input: VerifyResetOtpInput) =>
    publicCall<{ resetToken: string }>('/auth/verify-reset-otp', input),

  resetPassword: (input: ResetPasswordInput) => publicCall<null>('/auth/reset-password', input),
};

// ─── Business Categories API ──────────────────────────────────────────────────

export const categories = {
  list: () => publicGet<BusinessCategory[]>('/business-categories'),
};
