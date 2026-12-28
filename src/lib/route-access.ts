import type { useAccess } from '@/hooks/permissions/use-access';
import type { AppModuleKey } from '@/lib/api/app-access';

type AccessKey = keyof ReturnType<typeof useAccess>;

/**
 * The access each restricted page needs, by path prefix: the same keys the sidebar uses, so a
 * page hidden from the menu is also refused when its address is typed in. The API refuses the
 * data either way; this keeps the page from opening at all. Pages missing here are open to all.
 */
const ROUTE_ACCESS: ReadonlyArray<readonly [string, AccessKey]> = [
  ['/clients', 'canViewClients'],
  ['/requests', 'canViewRequests'],
  ['/jobs', 'canViewJobs'],
  ['/contracts', 'canViewContracts'],
  ['/invoices', 'canViewInvoices'],
  ['/payments', 'canViewPayments'],
  ['/analytics', 'canViewAnalytics'],
  ['/roles', 'canViewRoles'],
  ['/my-website', 'canViewMyWebsite'],
  ['/reviews', 'canViewReviews'],
  ['/ai-insights', 'canViewAiInsights'],
  ['/activity-logs', 'canViewActivityLogs'],
  ['/calls', 'canUseCalls'],
];

/** The access key a path needs, or null when every signed-in user may open it. O(routes). */
export function requiredAccessFor(pathname: string): AccessKey | null {
  const match = ROUTE_ACCESS.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return match ? match[1] : null;
}

/** The module each page belongs to, so a page an admin switched off says so instead of "no access". */
const ROUTE_MODULES: ReadonlyArray<readonly [string, AppModuleKey]> = [
  ['/clients', 'clients'],
  ['/requests', 'requests'],
  ['/jobs', 'jobs'],
  ['/contracts', 'contracts'],
  ['/invoices', 'invoices'],
  ['/payments', 'payments'],
  ['/analytics', 'analytics'],
  ['/roles', 'team'],
  ['/my-website', 'website'],
  ['/reviews', 'reviews'],
  ['/ai-insights', 'ai_insights'],
  ['/ai-advisor', 'ai_advisor'],
  ['/activity-logs', 'activity'],
  ['/calls', 'calls'],
];

/** The module a path belongs to, or null for pages no switch closes. O(routes). */
export function moduleForRoute(pathname: string): AppModuleKey | null {
  const match = ROUTE_MODULES.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return match ? match[1] : null;
}
