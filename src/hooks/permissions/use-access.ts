'use client';

import { hasPermission } from '@/common/auth/permissions';
import { usePermissions } from '@/hooks/permissions/use-permissions';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { isPlanAtLeast } from '@/lib/api-client';
import { useAppAccess } from '@/hooks/queries/use-app-access';

export function useAccess() {
  const { isOwner, permissions, isResolving: isResolvingPermissions } = usePermissions();
  const { sub, isLoading: isResolvingSubscription } = useSubscription();
  // Modules an admin switched off are hidden from everyone, owner included.
  const { isModuleOn: on } = useAppAccess();

  const can = (perm: string) => isOwner || hasPermission(permissions, perm);
  const isResolving = isResolvingPermissions || isResolvingSubscription;
  // The API's plan-gated feature keys. Until the plan loads, nothing is locked: the API still
  // refuses what the plan lacks.
  const hasFeature = (key: string) => !sub || sub.features.includes(key);

  return {
    isOwner,
    isResolving,

    // ── Sidebar pages ─────────────────────────────────────────────────────────
    canViewClients: on('clients') && can('clients.view'),
    canViewJobs: on('jobs') && can('jobs.view'),
    canViewInvoices: on('invoices') && can('invoices.view'),
    canViewPayments: on('payments') && can('payments.view'),
    canViewRequests: on('requests') && can('requests.view'),
    canViewContracts: on('contracts') && can('contracts.view'),
    canViewAnalytics: on('analytics') && can('analytics.view'),
    canViewSettings: can('settings.view'),
    canEditSettings: can('settings.edit'),
    // Owner-only pages
    canViewRoles: on('team') && isOwner,
    canViewMyWebsite: on('website') && isOwner,
    canViewReviews: on('reviews') && isOwner,
    canViewAiInsights: on('ai_insights') && isOwner,
    canViewAiAdvisor: on('ai_advisor') && isOwner && isPlanAtLeast(sub?.plan, 'growth'),
    canViewActivityLogs: on('activity') && isOwner,
    canViewReferrals: on('referrals') && isOwner,

    // ── Modules an admin can switch off (no permission of their own) ──────────
    canUseFiles: on('files'),
    canUseMessaging: on('messaging'),
    canUseCalls: on('calls'),

    // ── Plan-gated features (Growth and up) ───────────────────────────────────
    canUsePricingAssistant: hasFeature('ai.pricing-assistant'),
    canGenerateContracts: hasFeature('ai.contract-generator'),

    // ── Teams tabs ────────────────────────────────────────────────────────────
    canViewEmployees: on('team') && can('employees.view'),
    // Schedules and clocking in belong to the jobs module.
    canViewSchedules: on('jobs') && can('schedules.view'),
    // Time tracking reads /staff and clock history, both gated on employees.view.
    canViewTimeTracking: on('jobs') && on('team') && can('employees.view'),
    canViewTasks: on('tasks') && can('tasks.view'),
    // No permission needed; hidden only while messaging is switched off.
    canViewCommunications: on('messaging'),

    // ── Write operations (for conditionally hiding action buttons) ────────────
    canCreateContracts: can('contracts.create'),
    canEditContracts: can('contracts.edit'),
    canDeleteContracts: can('contracts.delete'),
    canEditClients: can('clients.edit'),
    canDeleteClients: can('clients.delete'),
    canEditRequests: can('requests.edit'),
    canDeleteJobs: can('jobs.delete'),
    canCreateInvoices: can('invoices.create'),
    canDeleteInvoices: can('invoices.delete'),
    canCreatePayments: can('payments.create'),
    canDeletePayments: can('payments.delete'),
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
