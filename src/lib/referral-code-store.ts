import { MAX_REFERRAL_CODE_LENGTH } from '@/lib/api/referrals';

// Before the account exists: the code from a `/signup?ref=` link, for this tab only.
const PENDING_KEY = 'servixos-referral-code';
// After: per account, so it survives signing out, new tabs and browser restarts until the
// business is created, and another account on the same browser never picks it up.
const accountKey = (userId: string) => `servixos-referral-code:${userId}`;

/** The API trims and ignores case; normalising here keeps cached code checks keyed consistently. */
export function normalizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase().slice(0, MAX_REFERRAL_CODE_LENGTH);
}

function read(storage: () => Storage, key: string): string {
  try {
    return storage().getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(storage: () => Storage, key: string, value: string) {
  try {
    if (value) storage().setItem(key, value);
    else storage().removeItem(key);
  } catch {
    // Private mode or storage full: the user can still type the code in onboarding.
  }
}

const session = () => sessionStorage;
const local = () => localStorage;

/**
 * Keeps the referral code from signup until the business is created with it (POST
 * /onboarding/approve), the only call that takes it.
 */
export const referralCodeStore = {
  /** Signup, before there is an account to keep it under. */
  setPending(code: string) {
    write(session, PENDING_KEY, code);
  },

  /** The account's code. A pending code from this tab's signup moves onto the account. */
  load(userId: string): string {
    const pending = read(session, PENDING_KEY);
    if (pending) {
      write(local, accountKey(userId), pending);
      write(session, PENDING_KEY, '');
      return pending;
    }
    return read(local, accountKey(userId));
  },

  set(userId: string, code: string) {
    write(local, accountKey(userId), code);
  },

  clear(userId: string) {
    write(local, accountKey(userId), '');
    write(session, PENDING_KEY, '');
  },
};
