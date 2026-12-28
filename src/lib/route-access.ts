import type { useAccess } from '@/hooks/permissions/use-access';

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
];

/** The access key a path needs, or null when every signed-in user may open it. O(routes). */
export function requiredAccessFor(pathname: string): AccessKey | null {
  const match = ROUTE_ACCESS.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  return match ? match[1] : null;
}
