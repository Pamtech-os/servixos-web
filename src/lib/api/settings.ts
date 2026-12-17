import type { Language } from '@/i18n/languages';
import { protectedGet, protectedRequest } from './core';

// ─── Types ────────────────────────────────────────────────────────────────────

export type RegistrationStatus = 'pending' | 'verified' | 'not_found' | 'unavailable';

/** Registry details of the business; null when no registration number was given. */
export interface BusinessRegistration {
  number: string;
  country: string;
  status: RegistrationStatus;
  /** Legal name from the registry; null until a lookup finds one. */
  registeredName: string | null;
  checkedAt: string | null;
  /** True only when the registry confirmed the number and returned a legal name. */
  verified: boolean;
}

export interface BusinessProfileSettings {
  name: string;
  categoryName: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  description: string | null;
  registration?: BusinessRegistration | null;
}

export interface UpdateBusinessProfileInput {
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  description?: string;
}

export interface NotificationPreferences {
  email: boolean;
  /** Pop-ups and the bell, for the whole business. */
  inApp: boolean;
  newClient: boolean;
  payment: boolean;
}

export interface UpdatePasswordInput {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const settings = {
  getProfile: async (businessId: string): Promise<BusinessProfileSettings> => {
    const envelope = await protectedGet<BusinessProfileSettings>('/settings/profile', businessId);
    return envelope.data;
  },

  updateProfile: (businessId: string, input: UpdateBusinessProfileInput): Promise<null> =>
    protectedRequest<null>('PATCH', '/settings/profile', businessId, input),

  getNotifications: async (businessId: string): Promise<NotificationPreferences> => {
    const envelope = await protectedGet<NotificationPreferences>(
      '/settings/notifications',
      businessId
    );
    return envelope.data;
  },

  updateNotifications: (
    businessId: string,
    input: Partial<NotificationPreferences>
  ): Promise<null> =>
    protectedRequest<null>('PATCH', '/settings/notifications', businessId, input),

  /** Saves the signed-in user's own language. */
  updateLanguage: (businessId: string, language: Language): Promise<{ language: Language }> =>
    protectedRequest<{ language: Language }>('PATCH', '/settings/language', businessId, { language }),

  updatePassword: (businessId: string, input: UpdatePasswordInput): Promise<null> =>
    protectedRequest<null>('PATCH', '/settings/password', businessId, input),

  deleteAccount: (businessId: string): Promise<null> =>
    protectedRequest<null>('DELETE', '/settings/account', businessId),
};
