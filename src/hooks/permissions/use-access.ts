'use client';

import { hasPermission } from '@/common/auth/permissions';
import { usePermissions } from '@/hooks/permissions/use-permissions';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { isPlanAtLeast } from '@/lib/api-client';

export function useAccess() {
  const { isOwner, permissions, isResolving: isResolvingPermissions } = usePermissions();
  const { sub, isLoading: isResolvingSubscription } = useSubscription();

  const can = (perm: string) => isOwner || hasPermission(permissions, perm);
  const isResolving = isResolvingPermissions || isResolvingSubscription;
  // The API's plan-gated feature keys. Until the plan loads, nothing is locked: the API still
  // refuses what the plan lacks.
  const hasFeature = (key: string) => !sub || sub.features.includes(key);

  return {
    isOwner,
    isResolving,

    // ── Sidebar pages ─────────────────────────────────────────────────────────
    canViewClients: can('clients.view'),
    canViewJobs: can('jobs.view'),
    canViewInvoices: can('invoices.view'),
    canViewPayments: can('payments.view'),
    canViewRequests: can('requests.view'),
    canViewAnalytics: can('analytics.view'),
    canViewSettings: can('settings.view'),
    // Owner-only pages
    canViewRoles: isOwner,
    canViewMyWebsite: isOwner,
    canViewReviews: isOwner,
    canViewAiInsights: isOwner,
    canViewAiAdvisor: isOwner && isPlanAtLeast(sub?.plan, 'growth'),
    canViewActivityLogs: isOwner,

    // ── Plan-gated features (Growth and up) ───────────────────────────────────
    canUsePricingAssistant: hasFeature('ai.pricing-assistant'),
    canGenerateContracts: hasFeature('ai.contract-generator'),

    // ── Teams tabs ────────────────────────────────────────────────────────────
    canViewEmployees: can('employees.view'),
    canViewSchedules: can('schedules.view'),
    // Time tracking reads /staff and clock history, both gated on employees.view.
    canViewTimeTracking: can('employees.view'),
    canViewTasks: can('tasks.view'),
    // Communications is always accessible — no permission required
    canViewCommunications: true,

    // ── Write operations (for conditionally hiding action buttons) ────────────
    canCreateClients: can('clients.create'),
    canEditClients: can('clients.edit'),
    canEditRequests: can('requests.edit'),
    canCreateJobs: can('jobs.create'),
    canCreateInvoices: can('invoices.create'),
    canCreatePayments: can('payments.create'),
    canCreateEmployees: can('employees.create'),
    canEditEmployees: can('employees.edit'),
    canDeleteEmployees: can('employees.delete'),
    canCreateSchedules: can('schedules.create'),
    canEditSchedules: can('schedules.edit'),
    canDeleteSchedules: can('schedules.delete'),
    canCreateTasks: can('tasks.create'),
    canEditTasks: can('tasks.edit'),
    canDeleteTasks: can('tasks.delete'),
  };
}
