'use client';

import { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/i18n/I18nProvider';
import { useUpgradePlan } from '@/common/state/upgrade-plan-context';
import { useSubscription } from '@/contexts/SubscriptionContext';
import type { SubscriptionRequiredInfo } from '@/common/network/http-client';
import { featureLabel } from '@/lib/plan-features';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Opens the upgrade modal for a plan-gated feature key (e.g. "ai.pricing-assistant"), from the
 * app's own check or from a 403 SUBSCRIPTION_REQUIRED's details.
 */
export function useFeatureUpgrade() {
  const t = useT();
  const router = useRouter();
  const { showUpgradeModal } = useUpgradePlan();
  const { sub } = useSubscription();

  return useCallback(
    (feature: string, info?: SubscriptionRequiredInfo | null) => {
      const upgradeUrl = info?.upgradeUrl || '/settings?tab=subscription';
      const current = info?.currentPlan || sub?.plan || '';
      showUpgradeModal({
        featureName: featureLabel(info?.feature || feature, t),
        currentPlan: current ? capitalize(current) : undefined,
        requiredPlan: capitalize(info?.requiredPlan || 'growth'),
        onUpgrade: () => router.push(upgradeUrl),
      });
    },
    [router, showUpgradeModal, sub?.plan, t]
  );
}
