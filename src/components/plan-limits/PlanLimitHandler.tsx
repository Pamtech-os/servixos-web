'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Gauge } from 'lucide-react';
import { useT, useTp } from '@/i18n/I18nProvider';
import { formatBusinessDate } from '@/i18n/business-date';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { useSubscriptionPlans, PLAN_USAGE_KEY } from '@/hooks/queries/use-subscription';
import { getPlanLimitInfo, type PlanLimitInfo } from '@/common/network/http-client';
import { apiEvents } from '@/lib/api-events';
import { openSettingsTab } from '@/lib/open-settings-tab';
import {
  DEFAULT_UPGRADE_URL,
  onPlanLimit,
  RESOURCE_LIMIT_KEY,
} from '@/components/plan-limits/plan-limit-store';

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Opens the API's upgrade link in the app; anything off-site falls back to the plans tab. */
function openUpgradeUrl(router: ReturnType<typeof useRouter>, upgradeUrl: string) {
  const url = new URL(upgradeUrl || DEFAULT_UPGRADE_URL, window.location.origin);
  if (url.origin !== window.location.origin) return openSettingsTab(router, 'subscription');
  if (url.pathname === '/settings') {
    return openSettingsTab(router, url.searchParams.get('tab') ?? 'subscription');
  }
  router.push(`${url.pathname}${url.search}`);
}

/**
 * Answers every plan cap that is reached, from a 403 PLAN_LIMIT_REACHED or from a list's "Add"
 * button that already knows the count is used up. Owners can go to the upgrade; employees,
 * who cannot change the plan, are asked to tell the owner.
 */
const PlanLimitHandler = () => {
  const t = useT();
  const tp = useTp();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { auth } = useAuth();
  const isOwner = auth.userRole === 'owner';
  const { profile } = useSubscription();
  const [info, setInfo] = useState<PlanLimitInfo | null>(null);
  const { data: plans } = useSubscriptionPlans();

  useEffect(() => {
    const offApi = apiEvents.on('PLAN_LIMIT_REACHED', (error) => {
      const next = getPlanLimitInfo(error);
      if (!next) return;
      // The count on screen was behind the server's.
      void queryClient.invalidateQueries({ queryKey: [PLAN_USAGE_KEY] });
      setInfo(next);
    });
    const offLocal = onPlanLimit(setInfo);
    return () => {
      offApi();
      offLocal();
    };
  }, [queryClient]);

  const close = () => setInfo(null);

  let title = '';
  let body: string[] = [];
  let planName = '';
  if (info) {
    title = t(`planLimit.${info.resource}.title`, { limit: info.limit });
    const target = info.requiredPlan
      ? plans?.find((p) => p.slug === info.requiredPlan)
      : undefined;
    planName = target?.name ?? (info.requiredPlan ? capitalize(info.requiredPlan) : '');
    const nextLimit = target?.limits[RESOURCE_LIMIT_KEY[info.resource]];

    if (info.requiredPlan && nextLimit != null) {
      body.push(
        nextLimit < 0
          ? t(`planLimit.unlimited.${info.resource}`, { plan: planName })
          : tp(`planLimit.allows.${info.resource}`, nextLimit, { plan: planName })
      );
    } else if (info.message) {
      body.push(info.message);
    }
    if (info.period === 'month' && info.resetsAt) {
      body.push(
        t('planLimit.resetsOn', { date: formatBusinessDate(info.resetsAt, profile?.timezone) })
      );
    }
    if (!isOwner && info.requiredPlan) body.push(t('planLimit.askOwner'));
    body = body.filter(Boolean);
  }

  const canUpgrade = isOwner && !!info?.requiredPlan;

  return (
    <Dialog open={!!info} onOpenChange={(open) => !open && close()}>
      <DialogContent className='border-destructive/40 sm:max-w-md'>
        <DialogHeader>
          <span className='mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive'>
            <Gauge size={20} />
          </span>
          <DialogTitle>{title}</DialogTitle>
          {body.length > 0 && <DialogDescription>{body.join(' ')}</DialogDescription>}
        </DialogHeader>
        <DialogFooter className='gap-2 sm:gap-2'>
          <Button variant='outline' onClick={close}>
            {t('planLimit.notNow')}
          </Button>
          {canUpgrade && (
            <Button
              className='gradient-bg border-0 text-white'
              onClick={() => {
                const url = info.upgradeUrl;
                close();
                openUpgradeUrl(router, url);
              }}
            >
              {t('planLimit.upgrade', { plan: planName })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default PlanLimitHandler;
