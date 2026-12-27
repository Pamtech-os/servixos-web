import { useCallback } from 'react';
import type { PlanLimitInfo, PlanLimitResource } from '@/common/network/http-client';
import type { SubscriptionPlanLimits } from '@/lib/api-client';
import { usePlanUsage } from '@/hooks/queries/use-subscription';

type Listener = (info: PlanLimitInfo) => void;

const listeners = new Set<Listener>();

/** Opens the app-wide plan limit dialog. */
export function showPlanLimit(info: PlanLimitInfo): void {
  listeners.forEach((fn) => fn(info));
}

export function onPlanLimit(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The plan limits field that caps each resource, to say what the next plan allows. */
export const RESOURCE_LIMIT_KEY: Record<PlanLimitResource, keyof SubscriptionPlanLimits> = {
  clients: 'maxClients',
  jobs: 'maxJobsPerMonth',
  invoices: 'maxInvoicesPerMonth',
  employees: 'maxEmployees',
};

export const DEFAULT_UPGRADE_URL = '/settings?tab=subscription';

/**
 * Checks the plan's cap before a create. Returns true, and opens the upgrade dialog, when the
 * resource has none left; the caller then skips its form. Without usage data it lets the create
 * through and the API's 403 opens the same dialog.
 */
export function usePlanLimitGuard() {
  const { data } = usePlanUsage();

  return useCallback(
    (resource: PlanLimitResource): boolean => {
      const usage = data?.usage[resource];
      if (!usage || usage.limit == null || usage.remaining == null || usage.remaining > 0) {
        return false;
      }
      showPlanLimit({
        resource,
        limit: usage.limit,
        used: usage.used,
        period: usage.period,
        resetsAt: usage.resetsAt,
        currentPlan: data.plan,
        requiredPlan: usage.upgradePlan,
        upgradeUrl: DEFAULT_UPGRADE_URL,
        message: '',
      });
      return true;
    },
    [data]
  );
}
