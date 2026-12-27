'use client';

import { useState, type ReactNode } from 'react';
import { Copy, Gift, Link2, Loader2 } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { formatBusinessDate } from '@/i18n/business-date';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import PaginationControls from '@/components/ui/pagination-controls';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { useReferralSummary, useReferrals } from '@/hooks/queries/use-referrals';
import { formatMinorUnits } from '@/lib/money';
import { cn } from '@/lib/utils';
import type { Referral, ReferralStatus, ReferralSummary } from '@/lib/api-client';

const PAGE_SIZE = 10;
const STATUSES: ReferralStatus[] = ['pending', 'qualified', 'rewarded', 'void', 'expired'];

const STATUS_LABELS: Record<ReferralStatus, TranslationKey> = {
  pending: 'referrals.status.pending',
  qualified: 'referrals.status.qualified',
  rewarded: 'referrals.status.rewarded',
  void: 'referrals.status.void',
  expired: 'referrals.status.expired',
};

const STATUS_STYLES: Record<ReferralStatus, string> = {
  pending: 'border-border bg-muted text-muted-foreground',
  qualified: 'border-primary/30 bg-primary/10 text-primary',
  rewarded: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
  void: 'border-destructive/30 bg-destructive/10 text-destructive',
  expired: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
};

type T = ReturnType<typeof useT>;
type DateFormatter = (iso: string) => string;

const copyText = async (text: string, success: string, t: T) => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(success);
  } catch {
    toast.error(t('referrals.copyFailed'));
  }
};

const statusDetail = (referral: Referral, t: T, date: DateFormatter): string => {
  switch (referral.status) {
    case 'pending':
      return t('referrals.detail.pending');
    case 'qualified':
      return referral.rewardAvailableAt
        ? t('referrals.detail.qualified', { date: date(referral.rewardAvailableAt) })
        : t('referrals.detail.qualifiedSoon');
    case 'rewarded':
      return referral.reward
        ? t('referrals.detail.rewarded', {
            amount: formatMinorUnits(referral.reward.amount, referral.reward.currency),
            date: date(referral.reward.appliedAt),
          })
        : t('referrals.status.rewarded');
    case 'void':
      return referral.voidReason === 'payment_reversed'
        ? t('referrals.detail.voidReversed')
        : t('referrals.detail.voidOther');
    case 'expired':
      return referral.expiresAt
        ? t('referrals.detail.expired', { date: date(referral.expiresAt) })
        : t('referrals.status.expired');
  }
};

// ─── Share card ───────────────────────────────────────────────────────────────

const ShareCard = ({ summary }: { summary: ReferralSummary }) => {
  const t = useT();
  const { terms } = summary;
  const percents = { referee: terms.refereeDiscountPercent, reward: terms.referrerRewardPercent };

  return (
    <Card>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <Gift className='h-5 w-5 text-primary' />
          {terms.enabled ? t('referrals.title', percents) : t('referrals.paused')}
        </CardTitle>
        {terms.enabled && <CardDescription>{t('referrals.terms', percents)}</CardDescription>}
      </CardHeader>
      <CardContent className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <p className='text-xs text-muted-foreground'>{t('referrals.yourCode')}</p>
          <p className='font-mono text-xl font-semibold tracking-wider' dir='ltr'>
            {summary.code}
          </p>
        </div>
        {terms.enabled && (
          <div className='flex flex-col gap-2 sm:flex-row'>
            <Button
              className='gradient-bg text-primary-foreground'
              onClick={() => void copyText(summary.shareUrl, t('referrals.linkCopied'), t)}
            >
              <Link2 className='h-4 w-4' /> {t('referrals.copyLink')}
            </Button>
            <Button
              variant='outline'
              onClick={() => void copyText(summary.code, t('referrals.codeCopied'), t)}
            >
              <Copy className='h-4 w-4' /> {t('referrals.copyCode')}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

// ─── Figures ──────────────────────────────────────────────────────────────────

const Figure = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className='rounded-xl border border-border bg-card p-4'>
    <div className='text-2xl font-semibold'>{children}</div>
    <p className='text-xs text-muted-foreground'>{label}</p>
  </div>
);

const Figures = ({ summary }: { summary: ReferralSummary }) => {
  const t = useT();
  const { stats, rewardsEarned } = summary;

  return (
    <div className='grid gap-3 sm:grid-cols-3'>
      <Figure label={t('referrals.statReferred')}>{stats.total}</Figure>
      <Figure label={t('referrals.statPaying')}>{stats.qualified + stats.rewarded}</Figure>
      <Figure label={t('referrals.statCredit')}>
        {rewardsEarned.length === 0
          ? 0
          : rewardsEarned.map((r) => (
              <p key={r.currency}>{formatMinorUnits(r.amount, r.currency)}</p>
            ))}
      </Figure>
    </div>
  );
};

// ─── Referred list ────────────────────────────────────────────────────────────

const ReferredList = ({ date }: { date: DateFormatter }) => {
  const t = useT();
  const [status, setStatus] = useState<ReferralStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch, isFetching } = useReferrals({
    status: status === 'all' ? undefined : status,
    page,
    limit: PAGE_SIZE,
  });
  const items = data?.data ?? [];

  return (
    <Card>
      <CardHeader className='flex flex-col gap-3 space-y-0 sm:flex-row sm:items-center sm:justify-between'>
        <CardTitle className='text-base'>{t('referrals.listTitle')}</CardTitle>
        <Select
          value={status}
          onValueChange={(value) => {
            setStatus(value as ReferralStatus | 'all');
            setPage(1);
          }}
        >
          <SelectTrigger className='w-full sm:w-48' aria-label={t('referrals.filterLabel')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>{t('referrals.filterAll')}</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {t(STATUS_LABELS[s])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className='space-y-2'>
        {isLoading ? (
          <div className='flex h-24 items-center justify-center'>
            <Loader2 className='h-5 w-5 animate-spin text-muted-foreground' />
          </div>
        ) : isError ? (
          <div className='flex h-24 flex-col items-center justify-center gap-2'>
            <p className='text-sm text-muted-foreground'>{t('referrals.loadFailed')}</p>
            <Button variant='outline' size='sm' onClick={() => void refetch()}>
              {t('referrals.tryAgain')}
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className='flex h-24 items-center justify-center rounded-xl border border-dashed border-border'>
            <p className='text-sm text-muted-foreground'>
              {status === 'all' ? t('referrals.empty') : t('referrals.emptyFiltered')}
            </p>
          </div>
        ) : (
          <div className={cn('space-y-2 transition-opacity', isFetching && 'opacity-60')}>
            {items.map((referral) => (
              <div
                key={referral.id}
                className='flex flex-col gap-2 rounded-xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between'
              >
                <div className='min-w-0'>
                  <p className='truncate text-sm font-medium'>{referral.businessName}</p>
                  <p className='text-xs text-muted-foreground'>
                    {statusDetail(referral, t, date)}
                  </p>
                </div>
                <div className='flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1'>
                  <span
                    className={cn(
                      'rounded-full border px-2 py-0.5 text-[11px] font-medium',
                      STATUS_STYLES[referral.status]
                    )}
                  >
                    {t(STATUS_LABELS[referral.status])}
                  </span>
                  <span className='text-xs text-muted-foreground'>
                    {t('referrals.joined', { date: date(referral.createdAt) })}
                  </span>
                </div>
              </div>
            ))}
          </div>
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

const ReferralsTab = () => {
  const t = useT();
  const { profile } = useSubscription();
  const { data: summary, isLoading, isError, refetch } = useReferralSummary();
  const date: DateFormatter = (iso) => formatBusinessDate(iso, profile?.timezone);

  if (isLoading) {
    return (
      <div className='space-y-4'>
        <Skeleton className='h-36 w-full' />
        <div className='grid gap-3 sm:grid-cols-3'>
          <Skeleton className='h-20' />
          <Skeleton className='h-20' />
          <Skeleton className='h-20' />
        </div>
      </div>
    );
  }

  if (isError || !summary) {
    return (
      <Card>
        <CardContent className='flex h-32 flex-col items-center justify-center gap-2'>
          <p className='text-sm text-muted-foreground'>{t('referrals.loadFailed')}</p>
          <Button variant='outline' size='sm' onClick={() => void refetch()}>
            {t('referrals.tryAgain')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { terms, referredBy } = summary;

  return (
    <div className='space-y-4'>
      <ShareCard summary={summary} />
      <Figures summary={summary} />

      {referredBy && (
        <p className='rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm'>
          {t('referrals.referredBy', {
            code: referredBy.code,
            percent: referredBy.discountPercent,
          })}
          {referredBy.discount &&
            ` ${t('referrals.referredByApplied', {
              amount: formatMinorUnits(referredBy.discount.amount, referredBy.discount.currency),
              date: date(referredBy.discount.appliedAt),
            })}`}
        </p>
      )}

      <ReferredList date={date} />

      <p className='text-xs text-muted-foreground'>
        {t('referrals.smallPrint', {
          holdDays: terms.holdDays,
          maxRewards: terms.maxRewardsPerYear,
          expiryDays: terms.rewardExpiryDays,
        })}
      </p>
    </div>
  );
};

export default ReferralsTab;
