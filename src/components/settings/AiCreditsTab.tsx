'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BatteryWarning, Info, Loader2, Sparkles } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { rich } from '@/i18n/rich';
import { formatBusinessDate } from '@/i18n/business-date';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import PaginationControls from '@/components/ui/pagination-controls';
import PacksDialog from '@/components/ai-credits/PacksDialog';
import StartSubscriptionNow from '@/components/ai-credits/StartSubscriptionNow';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { useAiCreditPurchases, useAiCreditsSummary } from '@/hooks/queries/use-ai-credits';
import { useSubscriptionPlans } from '@/hooks/queries/use-subscription';
import {
  useConfirmAiCreditPurchase,
  useRefreshAiCredits,
} from '@/hooks/mutations/use-ai-credits';
import { HttpError } from '@/common/network/http-client';
import {
  AI_CREDIT_FEATURES,
  CHECKOUT_SESSION_ID_PATTERN,
  type AiCreditFeature,
  type AiCreditsSummary,
} from '@/lib/api-client';
import { formatMinorUnits } from '@/lib/money';
import { cn } from '@/lib/utils';

const HISTORY_PAGE_SIZE = 10;

const FEATURE_LABELS: Record<AiCreditFeature, TranslationKey> = {
  advisor: 'aiCredits.feature.advisor',
  learning: 'aiCredits.feature.learning',
  'guidance-plan': 'aiCredits.feature.guidance-plan',
  contract: 'aiCredits.feature.contract',
  'price-estimate': 'aiCredits.feature.price-estimate',
};

const RULES: TranslationKey[] = [
  'aiCredits.rules.cost',
  'aiCredits.rules.order',
  'aiCredits.rules.rollover',
  'aiCredits.rules.packs',
  'aiCredits.rules.free',
  'aiCredits.rules.planChange',
  'aiCredits.rules.running',
];

// Credits come with 2 decimals: round what is left down and what is used up, so the screen
// never promises a credit that isn't there.
const left = (credits: number) => Math.max(0, Math.floor(credits));
const used = (credits: number) => Math.max(0, Math.ceil(credits));

type DateFormatter = (iso: string) => string;

// ─── Return from Stripe Checkout ──────────────────────────────────────────────

const CONFIRM_TOAST_ID = 'ai-credits-confirm';
// The first check runs on arrival, then these back-offs (~14 s in all) while the webhook catches up.
const CONFIRM_RETRY_DELAYS_MS = [2_000, 4_000, 8_000];
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Stripe sends the owner back with `purchase=success&session_id=…` or `purchase=cancelled`.
 * Confirming is idempotent and the webhook credits the pack too, so a slow one is never an error.
 */
function usePurchaseReturn() {
  const { t, tp } = useI18n();
  const confirm = useConfirmAiCreditPurchase();
  const refresh = useRefreshAiCredits();
  const handled = useRef(false);
  // The loop outlives renders; read the newest language and business through this.
  const latest = useRef({ t, tp, confirm, refresh });
  useEffect(() => {
    latest.current = { t, tp, confirm, refresh };
  });

  useEffect(() => {
    if (handled.current) return;
    const params = new URLSearchParams(window.location.search);
    const purchase = params.get('purchase');
    if (!purchase) return;
    // Clean the URL first so a reload or remount never confirms twice.
    handled.current = true;
    const sessionId = params.get('session_id');
    params.delete('purchase');
    params.delete('session_id');
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);

    if (purchase === 'cancelled') {
      toast.info(latest.current.t('aiCredits.cancelled'));
      return;
    }
    if (purchase !== 'success' || !sessionId || !CHECKOUT_SESSION_ID_PATTERN.test(sessionId)) {
      return;
    }

    void (async () => {
      toast.loading(latest.current.t('aiCredits.confirming'), { id: CONFIRM_TOAST_ID });
      for (let attempt = 0; attempt <= CONFIRM_RETRY_DELAYS_MS.length; attempt++) {
        if (attempt > 0) await sleep(CONFIRM_RETRY_DELAYS_MS[attempt - 1]);
        try {
          const result = await latest.current.confirm(sessionId);
          if (result.credited) {
            toast.success(latest.current.tp('aiCredits.added', result.credits ?? 0), {
              id: CONFIRM_TOAST_ID,
            });
            latest.current.refresh();
            return;
          }
        } catch (err) {
          // Invalid session: nothing to confirm and nothing to tell the owner.
          if (err instanceof HttpError && err.status === 400) {
            toast.dismiss(CONFIRM_TOAST_ID);
            return;
          }
          // 429 or a network blip: the next back-off is the retry.
        }
      }
      toast.info(latest.current.t('aiCredits.processing'), { id: CONFIRM_TOAST_ID });
      latest.current.refresh();
    })();
  }, []);
}

// ─── Meter ────────────────────────────────────────────────────────────────────

const LegendItem = ({ swatch, children }: { swatch: string; children: ReactNode }) => (
  <span className='flex items-center gap-1.5'>
    <span className={cn('h-2.5 w-2.5 shrink-0 rounded-sm', swatch)} aria-hidden='true' />
    {children}
  </span>
);

interface MeterCardProps {
  summary: AiCreditsSummary;
  planName: string;
  date: DateFormatter;
  onBuy: () => void;
}

const MeterCard = ({ summary, planName, date, onBuy }: MeterCardProps) => {
  const { t, tp, formatNumber } = useI18n();
  const { included, purchased } = summary;
  const totalLeft = left(summary.totalRemaining);
  const includedTotal = included.allowance + included.rollover;
  const includedUsed = Math.min(used(included.used), used(includedTotal));
  const includedLeft = left(included.remaining);
  const purchasedLeft = left(purchased.remaining);
  const isOut = summary.enforced && summary.totalRemaining <= 0;

  // Bar segments as shares of everything this period could spend. O(1).
  const barTotal = includedUsed + includedLeft + purchasedLeft;
  const share = (n: number) => (barTotal > 0 ? `${(n / barTotal) * 100}%` : '0%');

  // Five fixed features: filtering and sorting them is constant work.
  const usage = AI_CREDIT_FEATURES.map((feature) => ({
    feature,
    credits: used(summary.usageByFeature[feature] ?? 0),
    estimate: summary.estimates[feature],
  }))
    .filter((row) => row.credits > 0)
    .sort((a, b) => b.credits - a.credits);

  return (
    <Card>
      <CardHeader className='flex flex-row flex-wrap items-start justify-between gap-2 space-y-0'>
        <CardTitle className='text-lg'>
          {t('aiCredits.tab')} · {planName}
        </CardTitle>
        <p className='text-sm text-muted-foreground'>
          {t('aiCredits.resets', { date: date(summary.period.resetsAt) })}
        </p>
      </CardHeader>
      <CardContent className='space-y-5'>
        <p className='flex flex-wrap items-baseline gap-x-2 text-muted-foreground'>
          <span>
            {rich(tp('aiCredits.left', totalLeft, { count: '{count}' }), {
              count: (
                <span className='font-display text-5xl font-bold tracking-tight text-foreground'>
                  {formatNumber(totalLeft)}
                </span>
              ),
            })}
          </span>
          <span aria-hidden='true'>·</span>
          <span>{tp('aiCredits.actionsLeft', Math.max(0, summary.approxActionsLeft))}</span>
        </p>

        <div className='space-y-2.5'>
          <div
            className='flex h-3 w-full overflow-hidden rounded-full border border-border bg-muted'
            role='img'
            aria-label={t('aiCredits.included', {
              used: formatNumber(includedUsed),
              total: formatNumber(left(includedTotal)),
            })}
          >
            <div className='h-full bg-foreground/85' style={{ width: share(includedUsed) }} />
            <div className='h-full bg-primary' style={{ width: share(includedLeft) }} />
            <div className='h-full bg-muted-foreground/60' style={{ width: share(purchasedLeft) }} />
          </div>
          <div className='flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground'>
            <LegendItem swatch='bg-foreground/85'>
              {t('aiCredits.included', {
                used: formatNumber(includedUsed),
                total: formatNumber(left(includedTotal)),
              })}
            </LegendItem>
            <LegendItem swatch='bg-primary'>{tp('aiCredits.includedLeft', includedLeft)}</LegendItem>
            {purchasedLeft > 0 && (
              <LegendItem swatch='bg-muted-foreground/60'>
                {tp('aiCredits.purchasedShort', purchasedLeft)}
              </LegendItem>
            )}
          </div>
          {(included.rollover > 0 || (purchasedLeft > 0 && purchased.nextExpiryAt)) && (
            <div className='space-y-0.5 text-xs text-muted-foreground'>
              {included.rollover > 0 && <p>{tp('aiCredits.rollover', left(included.rollover))}</p>}
              {purchasedLeft > 0 && purchased.nextExpiryAt && (
                <p>
                  {tp('aiCredits.purchased', purchasedLeft, { date: date(purchased.nextExpiryAt) })}
                </p>
              )}
            </div>
          )}
        </div>

        {isOut && (
          <div className='flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3'>
            <BatteryWarning className='mt-0.5 h-4 w-4 shrink-0 text-destructive' />
            <div className='text-sm'>
              <p className='font-medium text-foreground'>{t('aiCredits.outTitle')}</p>
              <p className='text-muted-foreground'>
                {t('aiCredits.outBody', { date: date(summary.period.resetsAt) })}
              </p>
            </div>
          </div>
        )}

        <div>
          <p className='mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground'>
            {t('aiCredits.byFeature')}
          </p>
          {usage.length === 0 ? (
            <p className='border-t border-border py-3 text-sm text-muted-foreground'>
              {t('aiCredits.noUsage')}
            </p>
          ) : (
            <ul>
              {usage.map(({ feature, credits, estimate }) => (
                <li
                  key={feature}
                  className='flex items-center justify-between gap-3 border-t border-border py-3'
                >
                  <div className='min-w-0'>
                    <p className='text-sm'>{t(FEATURE_LABELS[feature])}</p>
                    {estimate != null && (
                      <p className='text-xs text-muted-foreground'>
                        {tp('aiCredits.estimate', estimate)}
                      </p>
                    )}
                  </div>
                  <span className='text-sm font-medium tabular-nums'>{formatNumber(credits)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!summary.isTrial && (
          <div className='space-y-1.5'>
            <Button
              className='gradient-bg border-0 text-white'
              disabled={!summary.canPurchase}
              onClick={onBuy}
            >
              <Sparkles /> {t('aiCredits.buy')}
            </Button>
            {!summary.canPurchase && summary.purchaseBlockedReason && (
              <p className='text-xs text-muted-foreground'>{summary.purchaseBlockedReason}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

// ─── Purchase history ─────────────────────────────────────────────────────────

const PurchaseHistory = ({ date }: { date: DateFormatter }) => {
  const { t, tp } = useI18n();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, isFetching, refetch } = useAiCreditPurchases({
    page,
    limit: HISTORY_PAGE_SIZE,
  });
  const lots = data?.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-base'>{t('aiCredits.history')}</CardTitle>
      </CardHeader>
      <CardContent className='space-y-2'>
        {isLoading ? (
          <div className='flex h-20 items-center justify-center'>
            <Loader2 className='h-5 w-5 animate-spin text-muted-foreground' />
          </div>
        ) : isError ? (
          <div className='flex h-20 flex-col items-center justify-center gap-2'>
            <p className='text-sm text-muted-foreground'>{t('aiCredits.loadFailed')}</p>
            <Button variant='outline' size='sm' onClick={() => void refetch()}>
              {t('aiCredits.tryAgain')}
            </Button>
          </div>
        ) : lots.length === 0 ? (
          <p className='rounded-xl border border-dashed border-border py-6 text-center text-sm text-muted-foreground'>
            {t('aiCredits.historyEmpty')}
          </p>
        ) : (
          <ul className={cn('space-y-2 transition-opacity', isFetching && 'opacity-60')}>
            {lots.map((lot) => {
              const source =
                lot.source === 'grant'
                  ? t('aiCredits.grant')
                  : lot.amountPaid != null && lot.currency
                    ? formatMinorUnits(lot.amountPaid, lot.currency)
                    : '';
              return (
                <li
                  key={lot.id}
                  className='flex flex-col gap-1 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between'
                >
                  <div className='min-w-0'>
                    <p className='text-sm font-medium'>
                      {tp('aiCredits.pack', lot.credits, { price: source })}
                    </p>
                    {lot.revoked ? (
                      <span className='mt-1 inline-flex rounded-full border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive'>
                        {t('aiCredits.refunded')}
                      </span>
                    ) : (
                      <p className='text-xs text-muted-foreground'>
                        {tp('aiCredits.lotDetail', left(lot.remaining), {
                          date: date(lot.expiresAt),
                        })}
                      </p>
                    )}
                  </div>
                  <span className='shrink-0 text-xs text-muted-foreground'>
                    {date(lot.createdAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {data?.meta && (
          <PaginationControls
            meta={data.meta}
            onPageChange={setPage}
            layout='centered'
            className='pt-2'
            buttonSize='sm'
          />
        )}
      </CardContent>
    </Card>
  );
};

// ─── Tab ──────────────────────────────────────────────────────────────────────

/** Owner only: Settings shows this tab to the owner alone, since every route answers 403 otherwise. */
const AiCreditsTab = () => {
  const { t, formatNumber } = useI18n();
  const { profile } = useSubscription();
  const { data: summary, isLoading, isError, refetch } = useAiCreditsSummary();
  const { data: plans } = useSubscriptionPlans();
  const [packsOpen, setPacksOpen] = useState(false);
  const date: DateFormatter = (iso) => formatBusinessDate(iso, profile?.timezone);
  usePurchaseReturn();

  if (isLoading) {
    return (
      <div className='space-y-4'>
        <Skeleton className='h-[420px] w-full rounded-xl' />
        <Skeleton className='h-32 w-full rounded-xl' />
      </div>
    );
  }

  if (isError || !summary) {
    return (
      <Card>
        <CardContent className='flex h-32 flex-col items-center justify-center gap-2'>
          <p className='text-sm text-muted-foreground'>{t('aiCredits.loadFailed')}</p>
          <Button variant='outline' size='sm' onClick={() => void refetch()}>
            {t('aiCredits.tryAgain')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const plan = plans?.find((p) => p.slug === summary.plan);
  const planName = plan?.name ?? summary.plan.charAt(0).toUpperCase() + summary.plan.slice(1);
  const monthly = plan?.limits.aiCreditsPerMonth;

  return (
    <div className='space-y-4'>
      {summary.isTrial && (
        <div className='flex flex-col gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex items-start gap-2'>
            <Info className='mt-0.5 h-4 w-4 shrink-0 text-blue-500' />
            <p className='text-sm'>
              {monthly != null
                ? t('aiCredits.trialBanner', {
                    count: formatNumber(left(summary.included.allowance)),
                    monthly: formatNumber(monthly),
                  })
                : summary.purchaseBlockedReason}
            </p>
          </div>
          <StartSubscriptionNow className='shrink-0' />
        </div>
      )}

      {!summary.enforced && (
        <p className='flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground'>
          <Info className='mt-0.5 h-4 w-4 shrink-0' />
          {t('aiCredits.beta')}
        </p>
      )}

      <MeterCard
        summary={summary}
        planName={planName}
        date={date}
        onBuy={() => setPacksOpen(true)}
      />

      <PurchaseHistory date={date} />

      <Card>
        <CardHeader>
          <CardTitle className='text-base'>{t('aiCredits.rulesTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className='list-disc space-y-1.5 ps-5 text-sm text-muted-foreground'>
            {RULES.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <PacksDialog open={packsOpen} onOpenChange={setPacksOpen} />
    </div>
  );
};

export default AiCreditsTab;
