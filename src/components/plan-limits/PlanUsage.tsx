'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { formatBusinessDate } from '@/i18n/business-date';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { usePlanUsage, useSubscriptionPlans } from '@/hooks/queries/use-subscription';
import type { PlanLimitResource } from '@/common/network/http-client';
import type { PlanResourceUsage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const RESOURCES: PlanLimitResource[] = ['jobs', 'invoices', 'clients', 'employees'];

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type T = ReturnType<typeof useI18n>['t'];
type FormatNumber = ReturnType<typeof useI18n>['formatNumber'];

/** "7 of 10 this month", "4 of 10", "Unlimited", or "Owner only" for a team capped at zero. */
function usageText(usage: PlanResourceUsage, t: T, n: FormatNumber): string {
  if (usage.limit == null) return t('planUsage.unlimited');
  if (usage.resource === 'employees' && usage.limit === 0) return t('planUsage.ownerOnly');
  const values = { used: n(usage.used), limit: n(usage.limit) };
  return usage.period === 'month' ? t('planUsage.thisMonth', values) : t('planUsage.total', values);
}

/** Settings → Subscription: a bar per capped resource, red once its cap is used up. */
export function PlanUsageCard() {
  const { t, language, formatNumber } = useI18n();
  const { profile } = useSubscription();
  const { data, isLoading, isError } = usePlanUsage();
  const { data: plans } = useSubscriptionPlans();
  const timeZone = profile?.timezone;

  if (isError) return null;

  const planName = data
    ? (plans?.find((p) => p.slug === data.plan)?.name ?? capitalize(data.plan))
    : '';
  let month = '';
  if (data) {
    try {
      month = new Date(data.periodStart).toLocaleDateString(language, { month: 'long', timeZone });
    } catch {
      month = new Date(data.periodStart).toLocaleDateString(language, { month: 'long' });
    }
  }

  return (
    <Card className='card-shadow'>
      <CardHeader className='flex flex-row flex-wrap items-baseline justify-between gap-2 space-y-0 pb-3'>
        <CardTitle className='text-base'>
          {data ? t('planUsage.heading', { plan: planName, month }) : t('planUsage.title')}
        </CardTitle>
        {data && (
          <span className='text-xs text-muted-foreground'>
            {t('planUsage.resets', { date: formatBusinessDate(data.periodEnd, timeZone) })}
          </span>
        )}
      </CardHeader>
      <CardContent className='space-y-3'>
        {isLoading || !data
          ? RESOURCES.map((r) => <Skeleton key={r} className='h-5 w-full' />)
          : RESOURCES.map((resource) => {
              const usage = data.usage[resource];
              if (!usage) return null;
              const capped = usage.limit != null && usage.limit > 0;
              const full = usage.limit != null && usage.remaining === 0 && usage.limit > 0;
              const percent = capped ? Math.min(100, (usage.used / usage.limit!) * 100) : 0;
              return (
                <div
                  key={resource}
                  className='grid grid-cols-[5.5rem_1fr_auto] items-center gap-3 text-sm'
                >
                  <span>{t(`planUsage.resource.${resource}`)}</span>
                  <div
                    className='h-2 overflow-hidden rounded-full border bg-muted'
                    role='progressbar'
                    aria-valuemin={0}
                    aria-valuemax={usage.limit ?? undefined}
                    aria-valuenow={usage.used}
                    aria-label={t(`planUsage.resource.${resource}`)}
                  >
                    <div
                      className={cn('h-full rounded-full', full ? 'bg-destructive' : 'bg-primary')}
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                  <span
                    className={cn(
                      'text-end tabular-nums',
                      full ? 'font-medium text-destructive' : 'text-muted-foreground'
                    )}
                  >
                    {usageText(usage, t, formatNumber)}
                  </span>
                </div>
              );
            })}
      </CardContent>
    </Card>
  );
}

/** "10 of 10 used" beside an "Add" button; nothing when the plan has no cap. */
export function PlanUsageHint({
  resource,
  className,
}: {
  resource: PlanLimitResource;
  className?: string;
}) {
  const { t, formatNumber } = useI18n();
  const { data } = usePlanUsage();
  const usage = data?.usage[resource];
  if (!usage || usage.limit == null) return null;
  const full = usage.remaining === 0;
  const text =
    resource === 'employees' && usage.limit === 0
      ? t('planUsage.ownerOnly')
      : t('planUsage.used', { used: formatNumber(usage.used), limit: formatNumber(usage.limit) });
  return (
    <span
      className={cn(
        'text-xs tabular-nums',
        full ? 'text-destructive' : 'text-muted-foreground',
        className
      )}
    >
      {text}
    </span>
  );
}
