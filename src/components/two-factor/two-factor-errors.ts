import { HttpError, getApiErrorMessage, getApiErrorEnglish } from '@/common/network/http-client';
import { TWO_FACTOR_MESSAGES } from '@/lib/api-client';

export type TwoFactorErrorAction =
  | { kind: 'password'; message: string }
  | { kind: 'code'; message: string }
  /** Too many wrong codes: 2FA checks are locked for 15 minutes. */
  | { kind: 'locked'; message: string }
  | { kind: 'restartSetup'; message: string }
  /** Status changed under us (already on / not on): refetch and close. */
  | { kind: 'refreshStatus'; message: string }
  | { kind: 'signOut'; message: string }
  | { kind: 'toast'; message: string };

const RATE_LIMIT_MESSAGE = 'Too many requests. Please try again in a minute.';

/** Maps a settings-route error to what the UI should do. These routes never use 401. */
export function classifyTwoFactorError(err: unknown): TwoFactorErrorAction {
  const message = getApiErrorMessage(err);
  // Branch on the English text; show `message`, which is in the user's language
  const english = getApiErrorEnglish(err);
  const status = err instanceof HttpError ? err.status : null;

  if (status === 429) {
    return english.toLowerCase().includes('incorrect codes')
      ? { kind: 'locked', message }
      : { kind: 'toast', message: RATE_LIMIT_MESSAGE };
  }
  if (status === 404 && english === TWO_FACTOR_MESSAGES.accountNotFound) {
    return { kind: 'signOut', message };
  }
  if (status === 409) return { kind: 'refreshStatus', message };
  if (status === 400) {
    switch (english) {
      case TWO_FACTOR_MESSAGES.incorrectPassword:
        return { kind: 'password', message };
      case TWO_FACTOR_MESSAGES.setupExpired:
        return { kind: 'restartSetup', message };
      case TWO_FACTOR_MESSAGES.notEnabled:
      case TWO_FACTOR_MESSAGES.alreadyEnabled:
        return { kind: 'refreshStatus', message };
      default:
        // Wrong code, or a code that isn't 6 digits / a 10-character recovery code.
        return { kind: 'code', message };
    }
  }
  return { kind: 'toast', message };
}
