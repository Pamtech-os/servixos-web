import { MAX_REFERRAL_CODE_LENGTH } from '@/lib/api/referrals';

const STORAGE_KEY = 'servixos-referral-code';

/** The API trims and ignores case; normalising here keeps cached code checks keyed consistently. */
export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase().slice(0, MAX_REFERRAL_CODE_LENGTH);
}

/**
 * The code from a `/signup?ref=` link, kept for this tab through account creation,
 * email verification and onboarding so it's still there when the business is created.
 */
export const referralCodeStore = {
  get(): string {
    try {
      return sessionStorage.getItem(STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  },
  set(code: string) {
    try {
      if (code) sessionStorage.setItem(STORAGE_KEY, code);
      else sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Private mode: the user can still type the code in onboarding
    }
  },
  clear() {
    referralCodeStore.set('');
  },
};
