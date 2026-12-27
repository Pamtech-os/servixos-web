'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Rocket } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { Button, type ButtonProps } from '@/components/ui/button';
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
import { toast } from '@/components/ui/sonner';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { useSubscriptionPlans, useTrialQuote } from '@/hooks/queries/use-subscription';
import { useResumeSubscriptionMutation } from '@/hooks/mutations/use-subscription';
import { useStartSubscriptionNow } from '@/hooks/mutations/use-ai-credits';
import { getApiErrorEnglish, getApiErrorMessage } from '@/common/network/http-client';
import { openSettingsTab } from '@/lib/open-settings-tab';
import { cn } from '@/lib/utils';

interface StartSubscriptionNowProps {
  /** Called once the API accepts, e.g. to close the dialog this sits in. */
  onStarted?: () => void;
  size?: ButtonProps['size'];
  className?: string;
}

/** Owner only. Renders nothing unless the business is trialing. */
const StartSubscriptionNow = ({ onStarted, size = 'sm', className }: StartSubscriptionNowProps) => {
  const { t, language } = useI18n();
  const router = useRouter();
  const { sub, refreshSubscription } = useSubscription();
  const { start, isPending, isActivating } = useStartSubscriptionNow();
  const resume = useResumeSubscriptionMutation();
  const [confirming, setConfirming] = useState(false);

  // The quote carries the amount in the subscription's own currency; fetched only to confirm.
  const { data: quote, isLoading: quoteLoading } = useTrialQuote(
    confirming ? (sub?.plan ?? '') : '',
    sub?.billingInterval ?? 'monthly'
  );
  const { data: plans } = useSubscriptionPlans();

  if (!sub || sub.status !== 'trialing') return null;

  const blockedReason: TranslationKey | null = sub.cancelAtPeriodEnd
    ? 'aiCredits.startNowCanceling'
    : !sub.hasPaymentMethod
      ? 'aiCredits.startNowNeedsCard'
      : null;

  const plan = plans?.find((p) => p.slug === sub.plan);
  const fallbackPrice = plan
    ? new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' }).format(
        (sub.billingInterval === 'yearly' ? plan.yearlyPriceUsd : plan.monthlyPriceUsd) / 100
      )
    : null;
  const price = quote?.formattedAmount ?? (quoteLoading ? null : fallbackPrice);

  const keepSubscription = () =>
    resume.mutate(undefined, {
      onSuccess: () => toast.success(t('billing.renewsNormal')),
      onError: (err) => toast.error(getApiErrorMessage(err)),
    });

  const handleError = (err: unknown) => {
    const message = getApiErrorMessage(err);
    const english = getApiErrorEnglish(err).toLowerCase();
    if (english.includes('already started')) {
      void refreshSubscription();
      toast.info(message);
    } else if (english.includes('scheduled to cancel')) {
      toast.error(message, { action: { label: t('billing.keepSub'), onClick: keepSubscription } });
    } else if (english.includes('payment method')) {
      toast.error(message, {
        action: {
          label: t('aiCredits.openBilling'),
          onClick: () => openSettingsTab(router, 'subscription'),
        },
      });
    } else {
      toast.error(message);
    }
  };

  const handleConfirm = async () => {
    try {
      const message = await start();
      toast.success(message);
      onStarted?.();
    } catch (err) {
      handleError(err);
    } finally {
      setConfirming(false);
    }
  };

  const busy = isPending || isActivating;

  return (
    <>
      <div className={cn('flex flex-col items-start gap-1', className)}>
        <Button
          size={size}
          className='gradient-bg border-0 text-white'
          disabled={!!blockedReason || busy}
          onClick={() => setConfirming(true)}
        >
          {busy ? <Loader2 className='animate-spin' /> : <Rocket />}
          {isActivating ? t('aiCredits.activating') : t('aiCredits.startNow')}
        </Button>
        {blockedReason && <p className='text-xs text-muted-foreground'>{t(blockedReason)}</p>}
      </div>

      <AlertDialog
        open={confirming}
        onOpenChange={(open) => {
          if (!open && !isPending) setConfirming(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('aiCredits.startNow')}</AlertDialogTitle>
            <AlertDialogDescription>
              {price ? (
                t('aiCredits.startNowConfirm', { price })
              ) : (
                <Loader2 className='h-4 w-4 animate-spin' />
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending}>{t('billing.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className='gradient-bg border-0 text-white'
              disabled={isPending || !price}
              onClick={(e) => {
                // Keep the dialog open until the request settles.
                e.preventDefault();
                void handleConfirm();
              }}
            >
              {isPending && <Loader2 className='animate-spin' />}
              {t('aiCredits.startNow')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default StartSubscriptionNow;
