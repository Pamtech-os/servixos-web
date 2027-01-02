import { publicGet } from './core';

/** A feature area an admin can switch off for the business portal. */
export type AppModuleKey =
  | 'clients'
  | 'requests'
  | 'jobs'
  | 'tasks'
  | 'invoices'
  | 'payments'
  | 'contracts'
  | 'messaging'
  | 'calls'
  | 'team'
  | 'files'
  | 'reviews'
  | 'website'
  | 'analytics'
  | 'activity'
  | 'ai_advisor'
  | 'ai_insights'
  | 'referrals';

export interface AppAvailability {
  available: boolean;
  /** The admin's message while the app is shut down, shown as written. */
  notice: string | null;
  disabledModules: AppModuleKey[];
}

export const appAccess = {
  /** Never refused itself, so a shut-down app can still say why. */
  get: () => publicGet<AppAvailability>('/app-access?portal=business'),
};
