import { protectedGet, protectedRequest, protectedRequestWithMessage } from './core';

// ─── Types ────────────────────────────────────────────────────────────────────

/** Onboarding details that only change through a request ServixOS approves. */
export type ProfileField =
  | 'businessName'
  | 'category'
  | 'description'
  | 'businessEmail'
  | 'businessPhone'
  | 'timezone'
  | 'firstName'
  | 'lastName'
  | 'ownerPhone'
  | 'country';

export type ProfileChangeStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface ProfileIdentity {
  businessName: string;
  categoryId: string;
  categoryName: string;
  description: string | null;
  businessEmail: string | null;
  businessPhone: string | null;
  timezone: string;
  firstName: string;
  lastName: string;
  ownerPhone: string | null;
  country: string | null;
}

export interface ProfileFieldChange {
  field: ProfileField;
  from: string | null;
  to: string;
  /** Readable form of `to` when it is an id (the category name). */
  label: string | null;
}

export interface ProfileChangeRequest {
  id: string;
  status: ProfileChangeStatus;
  changes: ProfileFieldChange[];
  reason: string;
  reviewNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface OwnerProfileChanges {
  identity: ProfileIdentity;
  pending: ProfileChangeRequest | null;
  latestReviewed: ProfileChangeRequest | null;
}

/** New values; only those that differ from today's are sent for review. */
export interface ProfileChangeInput {
  businessName?: string;
  categoryId?: string;
  /** Required with the "Other" category. */
  categoryName?: string;
  description?: string;
  businessEmail?: string;
  businessPhone?: string;
  timezone?: string;
  firstName?: string;
  lastName?: string;
  ownerPhone?: string;
  country?: string;
  reason: string;
}

// ─── API ──────────────────────────────────────────────────────────────────────

export const profileChanges = {
  /** Owner only. */
  get: async (businessId: string): Promise<OwnerProfileChanges> => {
    const envelope = await protectedGet<OwnerProfileChanges>(
      '/settings/profile-changes',
      businessId
    );
    return envelope.data;
  },

  submit: (businessId: string, input: ProfileChangeInput) =>
    protectedRequestWithMessage<ProfileChangeRequest>(
      'POST',
      '/settings/profile-changes',
      businessId,
      input
    ),

  cancel: (businessId: string, requestId: string): Promise<null> =>
    protectedRequest<null>('DELETE', `/settings/profile-changes/${requestId}`, businessId),
};
