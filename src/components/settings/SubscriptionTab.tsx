'use client';

import { useState } from 'react';
import { currentLanguage, useT, useTp } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { rich } from '@/i18n/rich';
import { formatBusinessDate } from '@/i18n/business-date';
import StartSubscriptionNow from '@/components/ai-credits/StartSubscriptionNow';
import { PlanUsageCard } from '@/components/plan-limits/PlanUsage';
import { motion } from 'framer-motion';
import {
  Check,
  Sparkles,
  Crown,
  Loader2,
  Clock,
  CheckCircle2,
  XCircle,
  Receipt,
  AlertTriangle,
  ArrowDown,
  CalendarClock,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { toast } from '@/components/ui/sonner';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useSubscriptionPlans, useSubscriptionTransactions } from '@/hooks/queries/use-subscription';
import { useClients } from '@/hooks/queries/use-clients';
import { useEmployees } from '@/hooks/queries/use-employees';
import {
  useUpgradePlanMutation,
  useDowngradePlanMutation,
  useUndoDowngradeMutation,
  useCancelSubscriptionMutation,
  useResumeSubscriptionMutation,
} from '@/hooks/mutations/use-subscription';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { useAuth } from '@/contexts/AuthContext';
import {
  type SubscriptionPlan,
  type SubscriptionTransaction,
  type BillingInterval,
  planOrder,
} from '@/lib/api-client';
import { getApiErrorMessage, HttpError } from '@/common/network/http-client';
import { formatMoney, fromMinorUnits } from '@/lib/money';
import {
  aiCreditsText,
  getLostFeatures,
  getPlanHighlights,
  getReducedLimits,
  limitText,
  type LimitKey,
} from '@/lib/plan-features';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const MANAGEABLE_STATUSES = new Set(['trialing', 'active', 'grace_period']);

/** "a, b and c", or "a, b, c and 2 more" past `max` items, joined the app language's way. */
function joinList(items: string[], t: ReturnType<typeof useT>, max = 3): string {
  const shown = items.slice(0, max);
  const rest = items.length - shown.length;
  if (rest > 0) shown.push(t('billing.andMore', { count: rest }));
  return new Intl.ListFormat(currentLanguage(), { type: 'conjunction' }).format(shown);
}

/** Plans only change while the subscription is in good standing (mirrors the API's 400s). */
function planChangeBlockedReason(
  status: string,
  cancelAtPeriodEnd: boolean
): TranslationKey | null {
  if (cancelAtPeriodEnd) return 'billing.keepFirst';
  if (status === 'active' || status === 'trialing') return null;
  return 'billing.settleFirst';
}

function centsToDisplay(cents: number): string {
  return new Intl.NumberFormat(currentLanguage(), {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function statusBadge(status: string, t: ReturnType<typeof useT>) {
  const map: Record<string, { label: TranslationKey; className: string }> = {
    incomplete:   { label: 'billing.stSetup', className: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
    trialing:     { label: 'billing.stTrial', className: 'bg-blue-500/10 text-blue-600 border-blue-500/20' },
    active:       { label: 'billing.stActive', className: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' },
    grace_period: { label: 'billing.stGrace', className: 'bg-amber-500/10 text-amber-600 border-amber-500/20' },
    locked:       { label: 'billing.stLocked', className: 'bg-destructive/10 text-destructive border-destructive/20' },
    canceled:     { label: 'billing.stCanceled', className: 'bg-muted text-muted-foreground border-border' },
  };
  const entry = map[status];
  const label = entry ? t(entry.label) : status;
  const className = entry?.className ?? 'bg-muted text-muted-foreground';
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}>{label}</span>;
}

function txStatusIcon(status: string) {
  if (status === 'success') return <CheckCircle2 className='h-3.5 w-3.5 text-emerald-500' />;
  if (status === 'failed')  return <XCircle className='h-3.5 w-3.5 text-destructive' />;
  return <Clock className='h-3.5 w-3.5 text-muted-foreground' />;
}

// ─── Plan card ────────────────────────────────────────────────────────────────

interface PlanCardProps {
  plan: SubscriptionPlan;
  isYearly: boolean;
  currentPlanSlug: string | null;
  currentStatus: string | null;
  hasActiveSubscription: boolean;
  onAction: (plan: SubscriptionPlan, interval: BillingInterval) => void;
  onDowngrade: (plan: SubscriptionPlan) => void;
  /** Set when this card's plan is the target of a scheduled downgrade, e.g. "15 Jan 2027". */
  scheduledStart: string | null;
  downgradeBlockedReason: TranslationKey | null;
  /** Set while upgrades are closed (during the trial); the button is disabled and says why. */
  upgradeBlockedReason: TranslationKey | null;
  canChangePlan: boolean;
  isActing: boolean;
  actingSlug: string | null;
  /** True while this card's upgrade waits for payment confirmation. */
  isProcessing: boolean;
  index: number;
}

const PlanCard = ({
  plan,
  isYearly,
  currentPlanSlug,
  currentStatus,
  hasActiveSubscription,
  onAction,
  onDowngrade,
  scheduledStart,
  downgradeBlockedReason,
  upgradeBlockedReason,
  canChangePlan,
  isActing,
  actingSlug,
  isProcessing,
  index,
}: PlanCardProps) => {
  const t = useT();
  const tp = useTp();
  const isCurrent = plan.slug === currentPlanSlug;
  const isDowngrade = currentPlanSlug ? planOrder(plan.slug) < planOrder(currentPlanSlug) : false;
  const interval = isYearly ? 'yearly' : 'monthly';
  const isPending = (isActing && actingSlug === plan.slug) || isProcessing;

  const displayPrice = isYearly
    ? centsToDisplay(Math.round(plan.yearlyPriceUsd / 12))
    : centsToDisplay(plan.monthlyPriceUsd);
  const billingNote = isYearly
    ? t('billing.billedYearly', { price: centsToDisplay(plan.yearlyPriceUsd) })
    : t('billing.billedMonthly');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1 }}
      className='h-full'
    >
      <Card
        className={`relative flex h-full flex-col overflow-hidden transition-all ${
          plan.isPopular
            ? 'border-primary/50 shadow-[0_0_30px_-8px_hsl(var(--primary)/0.3)]'
            : 'border-border'
        } ${isCurrent ? 'ring-2 ring-emerald-500/50' : ''}`}
      >
        {plan.isPopular && (
          <div className='absolute start-0 end-0 top-0 bg-gradient-to-r from-primary to-secondary py-1 text-center'>
            <span className='text-[10px] font-bold uppercase tracking-wider text-primary-foreground'>
              {t('billing.mostPopular')}
            </span>
          </div>
        )}

        <CardContent
          className={`flex flex-1 flex-col p-5 lg:p-6 ${plan.isPopular ? 'pt-10 lg:pt-10' : ''}`}
        >
          <div className='flex-1 space-y-4'>
            <div className='flex items-start justify-between gap-2'>
              <div>
                <h3 className='text-lg font-bold font-display'>{plan.name}</h3>
                <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>
                  {plan.description}
                </p>
              </div>
              {isCurrent && currentStatus && statusBadge(currentStatus, t)}
            </div>

            <div>
              <div className='flex items-baseline gap-1'>
                <span
                  className={`font-display text-3xl font-bold lg:text-4xl ${
                    plan.isPopular ? 'text-primary' : ''
                  }`}
                >
                  {displayPrice}
                </span>
                <span className='text-sm text-muted-foreground'>{t('billing.perMonth')}</span>
              </div>
              <p className='mt-0.5 text-xs text-muted-foreground'>{billingNote}</p>
              {isYearly && (
                <p className='mt-1 text-xs font-medium text-primary'>{t('billing.saveAnnual')}</p>
              )}
            </div>

            <div className='space-y-2 pt-2'>
              {getPlanHighlights(plan, t, tp).map((highlight) => (
                <div key={highlight} className='flex items-start gap-2'>
                  <Check
                    size={13}
                    className={`mt-0.5 shrink-0 ${plan.isPopular ? 'text-primary' : 'text-emerald-500'}`}
                  />
                  <span className='text-xs leading-relaxed'>{highlight}</span>
                </div>
              ))}
            </div>
          </div>

          <div className='mt-6'>
            {isCurrent ? (
              <Button variant='outline' className='w-full gap-1.5' disabled>
                <Crown size={14} /> {t('billing.currentPlan')}
              </Button>
            ) : scheduledStart ? (
              <Button variant='outline' className='w-full gap-1.5' disabled>
                <CalendarClock size={14} /> {t('billing.starts', { date: scheduledStart })}
              </Button>
            ) : isDowngrade && hasActiveSubscription ? (
              <div className='space-y-1.5'>
                <Button
                  variant='outline'
                  className='w-full gap-1.5'
                  disabled={isActing || !canChangePlan || !!downgradeBlockedReason}
                  onClick={() => onDowngrade(plan)}
                >
                  {isPending ? (
                    <Loader2 size={14} className='animate-spin' />
                  ) : (
                    <ArrowDown size={14} />
                  )}
                  {t('billing.downgrade')}
                </Button>
                {canChangePlan && downgradeBlockedReason && (
                  <p className='text-center text-xs text-muted-foreground'>
                    {t(downgradeBlockedReason)}
                  </p>
                )}
              </div>
            ) : (
              <div className='space-y-1.5'>
                <Button
                  className={`w-full gap-1.5 ${plan.isPopular ? 'gradient-bg text-primary-foreground' : ''}`}
                  variant={plan.isPopular ? 'default' : 'outline'}
                  disabled={isActing || !canChangePlan || !!upgradeBlockedReason}
                  onClick={() => onAction(plan, interval)}
                >
                  {isPending ? (
                    <Loader2 size={14} className='animate-spin' />
                  ) : (
                    <Sparkles size={14} />
                  )}
                  {isProcessing
                    ? t('billing.processing')
                    : hasActiveSubscription
                      ? t('billing.upgrade')
                      : t('billing.reactivate')}
                </Button>
                {upgradeBlockedReason && (
                  <p className='text-center text-xs text-muted-foreground'>
                    {t(upgradeBlockedReason)}
                  </p>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
};

// ─── Transaction history ──────────────────────────────────────────────────────

const TX_TYPE_LABELS: Record<string, TranslationKey> = {
  trial_start:          'billing.txTrialStart',
  subscription_created: 'billing.txCreated',
  payment_succeeded:    'billing.txPaid',
  payment_failed:       'billing.txFailed',
  plan_upgraded:        'billing.txUpgraded',
  plan_downgraded:      'billing.txDowngraded',
  downgrade_reversed:   'billing.txDowngradeReversed',
  canceled:             'billing.txCanceled',
  account_locked:       'billing.txLocked',
  account_restored:     'billing.txRestored',
  cancellation_reversed: 'billing.txCancelReversed',
};

// Pending `canceled` / `plan_downgraded` rows are scheduled changes, not completed ones.
const txLabel = (tx: SubscriptionTransaction, t: ReturnType<typeof useT>) => {
  if (tx.status === 'pending' && tx.type === 'canceled') return t('billing.txCancelScheduled');
  if (tx.status === 'pending' && tx.type === 'plan_downgraded') {
    return t('billing.txDowngradeScheduled');
  }
  const key = TX_TYPE_LABELS[tx.type];
  return key ? t(key) : tx.type;
};

const TransactionHistory = () => {
  const t = useT();
  const { data, isLoading } = useSubscriptionTransactions({ page: 1, limit: 10 });
  const { profile } = useSubscription();

  if (isLoading) {
    return (
      <div className='flex h-24 items-center justify-center'>
        <Loader2 className='h-5 w-5 animate-spin text-muted-foreground' />
      </div>
    );
  }

  const items = data?.data ?? [];

  if (!items.length) {
    return (
      <div className='flex h-24 items-center justify-center rounded-xl border border-dashed border-border'>
        <p className='text-sm text-muted-foreground'>{t('billing.noHistory')}</p>
      </div>
    );
  }

  return (
    <div className='space-y-2'>
      {items.map((tx) => (
        <div
          key={tx._id}
          className='flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-3'
        >
          <div className='flex items-center gap-2.5'>
            {txStatusIcon(tx.status)}
            <div>
              <p className='text-sm font-medium'>{txLabel(tx, t)}</p>
              <p className='text-xs text-muted-foreground'>{formatBusinessDate(tx.createdAt, profile?.timezone)}</p>
            </div>
          </div>
          <div className='text-end'>
            {tx.amountUsd > 0 && (
              <p className='text-sm font-semibold'>
                {formatMoney(fromMinorUnits(tx.amountUsd, tx.currency), tx.currency.toUpperCase())}
              </p>
            )}
            <p className='text-xs capitalize text-muted-foreground'>{tx.plan}</p>
          </div>
        </div>
      ))}
    </div>
  );
};

// ─── Main tab ─────────────────────────────────────────────────────────────────

const SubscriptionTab = () => {
  const t = useT();
  const tp = useTp();
  const [isYearly, setIsYearly] = useState(false);
  const [actingSlug, setActingSlug] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    plan: SubscriptionPlan;
    interval: BillingInterval;
  } | null>(null);
  const [pendingDowngrade, setPendingDowngrade] = useState<SubscriptionPlan | null>(null);

  const { data: plans, isLoading: plansLoading } = useSubscriptionPlans();
  const { profile, sub, pollUntilPlanUpdated, pendingPlan } = useSubscription();
  const fmt = (iso: string) => formatBusinessDate(iso, profile?.timezone);

  const upgradeMutation = useUpgradePlanMutation();
  const downgradeMutation = useDowngradePlanMutation();
  const undoDowngradeMutation = useUndoDowngradeMutation();
  const cancelMutation = useCancelSubscriptionMutation();
  const resumeMutation = useResumeSubscriptionMutation();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const { auth } = useAuth();
  const isOwner = auth.userRole === 'owner';
  const canManage = !!sub && MANAGEABLE_STATUSES.has(sub.status);
  const isEnding = canManage && !!sub?.cancelAtPeriodEnd;
  // Only a live subscription can be upgraded; canceled (or missing) ones are restarted by support.
  const hasActiveSubscription = !!sub?.plan && sub.status !== 'canceled';
  // cancelAt can be null in a rare Stripe case; fall back to the period/trial end.
  const endDate = sub?.cancelAt ?? sub?.currentPeriodEnd ?? sub?.trialEndsAt ?? null;
  const isChangingCancellation = cancelMutation.isPending || resumeMutation.isPending;

  const handleCancel = async () => {
    try {
      const { cancelAt } = await cancelMutation.mutateAsync();
      toast.success(
        cancelAt
          ? t('billing.endsOnToast', { date: fmt(cancelAt) })
          : t('billing.endsPeriodToast')
      );
      setConfirmCancel(false);
    } catch (err) {
      // Dialog stays open so the owner can retry.
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleResume = async () => {
    try {
      await resumeMutation.mutateAsync();
      toast.success(t('billing.renewsNormal'));
    } catch (err) {
      // 400 = already undone elsewhere; the onSettled refetch corrects the screen.
      if (err instanceof HttpError && err.status === 400) return;
      toast.error(getApiErrorMessage(err));
    }
  };

  const showRestartViaSupport = () => {
    // A canceled account can't restart billing yet (backend decision pending).
    toast.info(t('billing.contactSupport'), {
      description: t('billing.contactSupportBody'),
    });
  };

  const handlePlanAction = (plan: SubscriptionPlan, interval: BillingInterval) => {
    if (hasActiveSubscription) setPendingAction({ plan, interval });
    else showRestartViaSupport();
  };

  const handleUpgrade = async (plan: SubscriptionPlan, interval: BillingInterval) => {
    if (!isOwner) return;
    setActingSlug(plan.slug);
    try {
      await upgradeMutation.mutateAsync({ plan: plan.slug, billingInterval: interval });
      // The API answers before Stripe confirms; the plan changes when the webhook lands.
      pollUntilPlanUpdated({ slug: plan.slug, name: plan.name });
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setActingSlug(null);
    }
  };

  const handleDowngrade = async (plan: SubscriptionPlan) => {
    if (!isOwner) return;
    setActingSlug(plan.slug);
    try {
      const { message } = await downgradeMutation.mutateAsync(plan.slug);
      // onSettled refetches /me, which also re-gates features when a trial switches immediately.
      toast.success(message);
      setPendingDowngrade(null);
    } catch (err) {
      // Dialog stays open: on a 500 nothing changed server-side, so confirming again is a retry.
      toast.error(getApiErrorMessage(err));
    } finally {
      setActingSlug(null);
    }
  };

  const handleUndoDowngrade = async () => {
    try {
      const { message } = await undoDowngradeMutation.mutateAsync();
      toast.success(message);
    } catch (err) {
      // 400 = nothing scheduled any more; the onSettled refetch corrects the screen.
      if (err instanceof HttpError && err.status === 400) return;
      toast.error(getApiErrorMessage(err));
    }
  };

  // Plan buttons stay locked until the webhook confirms an upgrade, so a second change can't race it.
  const isActing = upgradeMutation.isPending || downgradeMutation.isPending || !!pendingPlan;

  const sortedPlans = [...(plans ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const planBySlug = new Map(sortedPlans.map((p) => [p.slug, p]));
  const currentPlan = sub ? planBySlug.get(sub.plan) : undefined;

  const scheduledPlan = sub?.scheduledPlan ? planBySlug.get(sub.scheduledPlan) : undefined;
  const scheduledChangeAt = sub?.scheduledChangeAt ?? null;
  const scheduledLosses = scheduledPlan && sub ? getLostFeatures(sub.features, scheduledPlan, t) : [];

  const downgradeBlockedReason = sub
    ? planChangeBlockedReason(sub.status, sub.cancelAtPeriodEnd)
    : null;

  // Prefetch usage as soon as a downgrade is possible so the confirm dialog opens with real numbers.
  // limit: 1 because only meta.total is needed.
  const canDowngrade =
    isOwner &&
    hasActiveSubscription &&
    !downgradeBlockedReason &&
    !!currentPlan &&
    sortedPlans.some((p) => p.displayOrder < currentPlan.displayOrder);
  const { data: clientsPage } = useClients({ limit: 1 }, { enabled: canDowngrade });
  const { data: employeesPage } = useEmployees(
    { limit: 1 },
    { enabled: canDowngrade && !!sub?.features.includes('employees.manage') }
  );
  // Only totals (not per-month counts) exist, so jobs/invoices/AI limits show as caps alone.
  const usage: Partial<Record<LimitKey, number>> = {
    maxClients: clientsPage?.meta.total,
    maxEmployees: employeesPage?.meta.total,
  };

  /** "$29/month" on the business's current billing interval, which a downgrade keeps. */
  const priceOnCurrentInterval = (plan: SubscriptionPlan) =>
    sub?.billingInterval === 'yearly'
      ? t('billing.pricePerYear', { price: centsToDisplay(plan.yearlyPriceUsd) })
      : t('billing.pricePerMonth', { price: centsToDisplay(plan.monthlyPriceUsd) });

  const downgradeLostFeatures =
    pendingDowngrade && sub ? getLostFeatures(sub.features, pendingDowngrade, t) : [];
  const downgradeReducedLimits =
    pendingDowngrade && currentPlan ? getReducedLimits(currentPlan, pendingDowngrade, t) : [];
  const isTrialing = sub?.status === 'trialing';

  return (
    <div className='space-y-8'>
      {/* Current plan summary */}
      {sub && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className='space-y-3 rounded-2xl border border-border bg-muted/30 px-5 py-4'
        >
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <div className='flex items-center gap-3'>
              <div className='flex h-9 w-9 items-center justify-center rounded-xl gradient-bg'>
                <Crown className='h-4 w-4 text-white' />
              </div>
              <div>
                <p className='text-sm font-semibold capitalize'>
                  {t('billing.planName', { plan: sub.plan })}
                </p>
                <p className='text-xs text-muted-foreground'>
                  {sub.billingInterval === 'yearly'
                    ? t('billing.intervalYearly')
                    : t('billing.intervalMonthly')}
                </p>
              </div>
            </div>
            <div className='flex flex-wrap items-center gap-2'>
              {statusBadge(sub.status, t)}
              {isEnding ? (
                endDate && (
                  <span className='flex items-center gap-1 text-xs text-amber-600'>
                    <Clock className='h-3 w-3' />
                    {t('billing.ends', { date: fmt(endDate) })}
                  </span>
                )
              ) : (
                <>
                  {sub.currentPeriodEnd && (
                    <span className='flex items-center gap-1 text-xs text-muted-foreground'>
                      <Receipt className='h-3 w-3' />
                      {t('billing.renews', { date: fmt(sub.currentPeriodEnd) })}
                    </span>
                  )}
                  {sub.trialEndsAt && sub.status === 'trialing' && (
                    <span className='flex items-center gap-1 text-xs text-blue-600'>
                      <Clock className='h-3 w-3' />
                      {t('billing.trialEnds', { date: fmt(sub.trialEndsAt) })}
                    </span>
                  )}
                </>
              )}
              {canManage && isOwner && !isEnding && (
                <Button
                  variant='ghost'
                  size='sm'
                  className='text-muted-foreground'
                  disabled={isChangingCancellation}
                  onClick={() => setConfirmCancel(true)}
                >
                  {t('billing.cancelSub')}
                </Button>
              )}
            </div>
          </div>

          {isTrialing && isOwner && !isEnding && (
            <div
              role='note'
              className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3'
            >
              <p className='text-sm text-foreground'>
                {sub.trialEndsAt
                  ? t('billing.trialUpgradeNotice', { date: fmt(sub.trialEndsAt) })
                  : t('billing.trialUpgradeNoticeNoDate')}
              </p>
              <StartSubscriptionNow className='shrink-0' />
            </div>
          )}

          {pendingPlan && (
            <div
              role='status'
              className='flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3'
            >
              <Loader2 className='mt-0.5 h-4 w-4 shrink-0 animate-spin text-primary' />
              <div className='text-sm'>
                <p className='font-medium text-foreground'>
                  {t('billing.processingUpgrade', { plan: pendingPlan.name })}
                </p>
                <p className='mt-0.5 text-muted-foreground'>
                  {t('billing.processingBody')}
                </p>
              </div>
            </div>
          )}

          {isEnding && (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3'>
              <div className='flex items-start gap-2'>
                <AlertTriangle className='mt-0.5 h-4 w-4 shrink-0 text-amber-600' />
                <div className='text-sm'>
                  <p className='font-medium text-foreground'>
                    {endDate
                      ? t('billing.endsOnBanner', { date: fmt(endDate) })
                      : t('billing.endsPeriodBanner')}
                  </p>
                  {!isOwner && (
                    <p className='mt-0.5 text-xs text-muted-foreground'>
                      {t('billing.ownerOnlyChange')}
                    </p>
                  )}
                </div>
              </div>
              {isOwner && (
                <Button
                  size='sm'
                  className='gradient-bg border-0 text-white'
                  disabled={isChangingCancellation}
                  onClick={() => void handleResume()}
                >
                  {resumeMutation.isPending && <Loader2 className='animate-spin' />}
                  {t('billing.keepSub')}
                </Button>
              )}
            </div>
          )}

          {sub.scheduledPlan && (
            <div className='flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3'>
              <div className='flex items-start gap-2'>
                <CalendarClock className='mt-0.5 h-4 w-4 shrink-0 text-blue-600' />
                <div className='text-sm'>
                  <p className='font-medium text-foreground'>{t('billing.downgradeScheduled')}</p>
                  <p className='mt-0.5 text-muted-foreground'>
                    {rich(
                      scheduledChangeAt
                        ? t('billing.scheduledUntilDate', { date: fmt(scheduledChangeAt) })
                        : t('billing.scheduledUntilRenewal'),
                      { plan: <span className='capitalize'>{sub.plan}</span> }
                    )}{' '}
                    {scheduledPlan
                      ? t('billing.scheduledThenPrice', {
                          plan: scheduledPlan.name,
                          price: priceOnCurrentInterval(scheduledPlan),
                        })
                      : t('billing.scheduledThen', { plan: sub.scheduledPlan })}
                    {scheduledLosses.length > 0 &&
                      ` ${t('billing.scheduledLoses', { features: joinList(scheduledLosses, t) })}`}
                  </p>
                  {!isOwner && (
                    <p className='mt-0.5 text-xs text-muted-foreground'>
                      {t('billing.ownerOnlyChange')}
                    </p>
                  )}
                </div>
              </div>
              {isOwner && (
                <Button
                  size='sm'
                  variant='outline'
                  disabled={undoDowngradeMutation.isPending}
                  onClick={() => void handleUndoDowngrade()}
                >
                  {undoDowngradeMutation.isPending && <Loader2 className='animate-spin' />}
                  {t('billing.undoDowngrade')}
                </Button>
              )}
            </div>
          )}
        </motion.div>
      )}

      <PlanUsageCard />

      {/* Billing toggle */}
      <div className='flex flex-col items-center justify-center gap-2 md:gap-3'>
        <div className='flex items-center gap-3 rounded-full border border-border bg-muted/50 px-4 py-2'>
          <Label
            htmlFor='billing-toggle'
            className={`cursor-pointer text-sm transition-colors ${
              !isYearly ? 'font-semibold text-foreground' : 'text-muted-foreground'
            }`}
          >
            {t('billing.monthly')}
          </Label>
          <Switch id='billing-toggle' checked={isYearly} onCheckedChange={setIsYearly} />
          <Label
            htmlFor='billing-toggle'
            className={`cursor-pointer text-sm transition-colors ${
              isYearly ? 'font-semibold text-foreground' : 'text-muted-foreground'
            }`}
          >
            {t('billing.yearly')}
          </Label>
        </div>
        {isYearly && (
          <motion.p
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className='text-center text-sm font-medium text-primary'
          >
            {t('billing.saveAnnual')}
          </motion.p>
        )}
      </div>

      {!isOwner && (
        <p className='text-center text-sm text-muted-foreground'>
          {t('billing.ownerOnlyPlan')}
        </p>
      )}

      {/* Plans grid */}
      {plansLoading ? (
        <div className='flex h-48 items-center justify-center'>
          <Loader2 className='h-6 w-6 animate-spin text-muted-foreground' />
        </div>
      ) : (
        <div className='grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3'>
          {sortedPlans.map((plan, i) => (
            <PlanCard
              key={plan.slug}
              plan={plan}
              isYearly={isYearly}
              currentPlanSlug={sub?.plan ?? null}
              currentStatus={sub?.status ?? null}
              hasActiveSubscription={hasActiveSubscription}
              onAction={handlePlanAction}
              onDowngrade={setPendingDowngrade}
              scheduledStart={
                plan.slug === sub?.scheduledPlan && scheduledChangeAt ? fmt(scheduledChangeAt) : null
              }
              downgradeBlockedReason={downgradeBlockedReason}
              upgradeBlockedReason={isTrialing ? 'billing.upgradeAfterTrial' : null}
              canChangePlan={isOwner}
              isActing={isActing}
              actingSlug={actingSlug}
              isProcessing={pendingPlan?.slug === plan.slug}
              index={i}
            />
          ))}
        </div>
      )}

      {/* Billing history */}
      <div className='space-y-4'>
        <h3 className='text-base font-semibold'>{t('billing.history')}</h3>
        {isOwner ? (
          <TransactionHistory />
        ) : (
          <p className='text-sm text-muted-foreground'>
            {t('billing.ownerOnlyHistory')}
          </p>
        )}
      </div>

      {/* Upgrade / subscribe confirmation */}
      <AlertDialog
        open={!!pendingAction}
        onOpenChange={(open) => { if (!open) setPendingAction(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('billing.upgradeTitle', { plan: pendingAction?.plan.name ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {rich(t('billing.upgradeBody'), {
                current: <strong className='text-foreground capitalize'>{sub?.plan}</strong>,
                plan: <strong className='text-foreground'>{pendingAction?.plan.name}</strong>,
                price: (
                  <strong className='text-foreground'>
                    {pendingAction &&
                      (pendingAction.interval === 'yearly'
                        ? t('billing.pricePerYear', {
                            price: centsToDisplay(pendingAction.plan.yearlyPriceUsd),
                          })
                        : t('billing.pricePerMonth', {
                            price: centsToDisplay(pendingAction.plan.monthlyPriceUsd),
                          }))}
                  </strong>
                ),
              })}
              {scheduledPlan && (
                <> {t('billing.upgradeCancelsDowngrade', { plan: scheduledPlan.name })}</>
              )}
              {isEnding && endDate && (
                <>
                  {' '}
                  {rich(t('billing.upgradeStillEnding', { date: fmt(endDate) }), {
                    keep: <strong className='text-foreground'>{t('billing.keepSub')}</strong>,
                  })}
                </>
              )}
            </AlertDialogDescription>
            {pendingAction && aiCreditsText(pendingAction.plan, tp) && (
              <p className='flex items-center gap-1.5 text-sm font-medium text-foreground'>
                <Sparkles size={14} className='text-primary' />
                {aiCreditsText(pendingAction.plan, tp)}
              </p>
            )}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('billing.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className='gradient-bg border-0 text-white'
              onClick={() => {
                if (pendingAction) {
                  void handleUpgrade(pendingAction.plan, pendingAction.interval);
                  setPendingAction(null);
                }
              }}
            >
              {t('billing.confirmUpgrade')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Downgrade confirmation */}
      <AlertDialog
        open={!!pendingDowngrade}
        onOpenChange={(open) => {
          if (!open && !downgradeMutation.isPending) setPendingDowngrade(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('billing.downgradeTitle', { plan: pendingDowngrade?.name ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className='space-y-3 text-sm text-muted-foreground'>
                <p>
                  {isTrialing ? (
                    rich(t('billing.downgradeNow'), {
                      plan: <strong className='text-foreground'>{pendingDowngrade?.name}</strong>,
                    })
                  ) : (
                    rich(t('billing.downgradeLater'), {
                      current: (
                        <strong className='text-foreground'>{currentPlan?.name ?? sub?.plan}</strong>
                      ),
                      date: (
                        <strong className='text-foreground'>
                          {sub?.currentPeriodEnd
                            ? fmt(sub.currentPeriodEnd)
                            : t('billing.periodEnd')}
                        </strong>
                      ),
                      plan: <strong className='text-foreground'>{pendingDowngrade?.name}</strong>,
                      price: pendingDowngrade ? priceOnCurrentInterval(pendingDowngrade) : '',
                    })
                  )}
                </p>
                {(downgradeLostFeatures.length > 0 || downgradeReducedLimits.length > 0) && (
                  <div>
                    <p className='font-medium text-foreground'>
                      {isTrialing ? t('billing.loseNow') : t('billing.loseLater')}
                    </p>
                    <ul className='mt-1.5 list-disc space-y-0.5 ps-5'>
                      {downgradeLostFeatures.map((label) => (
                        <li key={label}>{label}</li>
                      ))}
                      {downgradeReducedLimits.map(({ key, label, from, to }) => {
                        const used = usage[key];
                        const over = used != null && used > to;
                        return (
                          <li key={key}>
                            {label}: {limitText(from, t)} → {limitText(to, t)}
                            {used != null && (
                              <span className={over ? 'font-medium text-amber-600' : undefined}>
                                {' '}
                                {over
                                  ? t('billing.youHaveOver', {
                                      count: used,
                                      over: used - to,
                                      plan: pendingDowngrade?.name ?? '',
                                    })
                                  : t('billing.youHave', { count: used })}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                <p>{t('billing.dataKept')}</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={downgradeMutation.isPending}>{currentPlan
                ? t('billing.keepPlanName', { plan: currentPlan.name })
                : t('billing.keepPlan')}
            </AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              disabled={downgradeMutation.isPending}
              onClick={(e) => {
                // Keep the dialog open until the request settles; handleDowngrade closes it on success.
                e.preventDefault();
                if (pendingDowngrade) void handleDowngrade(pendingDowngrade);
              }}
            >
              {downgradeMutation.isPending && <Loader2 className='animate-spin' />}
              {t('billing.downgradeTo', { plan: pendingDowngrade?.name ?? '' })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancel confirmation */}
      <AlertDialog
        open={confirmCancel}
        onOpenChange={(open) => {
          if (!open && !cancelMutation.isPending) setConfirmCancel(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className='capitalize'>
              {t('billing.cancelTitle', { plan: sub?.plan ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {sub?.status === 'trialing' ? (
                rich(t('billing.cancelTrialBody'), {
                  date: (
                    <strong className='text-foreground'>
                      {sub.trialEndsAt ? fmt(sub.trialEndsAt) : t('billing.trialEnd')}
                    </strong>
                  ),
                })
              ) : (
                rich(t('billing.cancelPaidBody'), {
                  date: (
                    <strong className='text-foreground'>
                      {sub?.currentPeriodEnd ? fmt(sub.currentPeriodEnd) : t('billing.periodEnd')}
                    </strong>
                  ),
                })
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelMutation.isPending}>{t('billing.keepPlan')}</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              disabled={cancelMutation.isPending}
              onClick={(e) => {
                // Keep the dialog open until the request settles; handleCancel closes it on success.
                e.preventDefault();
                void handleCancel();
              }}
            >
              {cancelMutation.isPending && <Loader2 className='animate-spin' />}
              {t('billing.cancelPlan')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SubscriptionTab;
