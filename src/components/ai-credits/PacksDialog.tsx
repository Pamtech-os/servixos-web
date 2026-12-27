'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import {
  AI_CREDITS_KEY,
  AI_CREDIT_PACKS_KEY,
  useAiCreditPacks,
} from '@/hooks/queries/use-ai-credits';
import { useBuyAiCreditPack } from '@/hooks/mutations/use-ai-credits';
import {
  getApiErrorEnglish,
  getApiErrorMessage,
  HttpError,
} from '@/common/network/http-client';
import { openSettingsTab } from '@/lib/open-settings-tab';
import type { AiCreditPack } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface PacksDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Owner only, and only opened while the summary says `canPurchase`. */
const PacksDialog = ({ open, onOpenChange }: PacksDialogProps) => {
  const { t, tp, language } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { businessId } = useBusinessAuth();
  const { data: packs, isLoading, isError, refetch } = useAiCreditPacks(open);
  const buy = useBuyAiCreditPack();

  // Packs are always charged in USD, whatever the subscription currency.
  const usd = useMemo(
    () => new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' }),
    [language]
  );

  const openBilling = () => {
    onOpenChange(false);
    openSettingsTab(router, 'subscription');
  };

  const handleBuyError = (err: unknown, pack: AiCreditPack) => {
    const message = getApiErrorMessage(err);
    if (!(err instanceof HttpError)) {
      toast.error(message);
      return;
    }
    if (err.status === 403) {
      // Buying became impossible since the summary loaded: refetch so the button disables.
      void queryClient.invalidateQueries({ queryKey: [AI_CREDITS_KEY, businessId] });
      const english = getApiErrorEnglish(err).toLowerCase();
      const needsBilling = english.includes('payment method') || english.includes('must be active');
      toast.error(message, needsBilling ? { action: { label: t('aiCredits.openBilling'), onClick: openBilling } } : undefined);
      if (!needsBilling) onOpenChange(false);
      return;
    }
    if (err.status === 400) {
      void queryClient.invalidateQueries({ queryKey: [AI_CREDIT_PACKS_KEY, businessId] });
      toast.error(message);
      return;
    }
    if (err.status >= 500) {
      toast.error(message, {
        action: { label: t('aiCredits.tryAgain'), onClick: () => startCheckout(pack) },
      });
      return;
    }
    toast.error(message);
  };

  const startCheckout = (pack: AiCreditPack) =>
    buy.mutate(pack.id, { onError: (err) => handleBuyError(err, pack) });

  const buyingId = buy.isPending ? buy.variables : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !buyingId && onOpenChange(next)}>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>{t('aiCredits.buy')}</DialogTitle>
          <DialogDescription>{t('aiCredits.packsNote')}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className='space-y-2'>
            <Skeleton className='h-[72px] w-full' />
            <Skeleton className='h-[72px] w-full' />
            <Skeleton className='h-[72px] w-full' />
          </div>
        ) : isError || !packs ? (
          <div className='flex flex-col items-center gap-2 py-6'>
            <p className='text-sm text-muted-foreground'>{t('aiCredits.loadFailed')}</p>
            <Button variant='outline' size='sm' onClick={() => void refetch()}>
              {t('aiCredits.tryAgain')}
            </Button>
          </div>
        ) : (
          <div className='space-y-2'>
            {packs.map((pack) => {
              const isBuying = buyingId === pack.id;
              return (
                <button
                  key={pack.id}
                  type='button'
                  disabled={!!buyingId}
                  onClick={() => startCheckout(pack)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-start transition-colors',
                    'hover:border-primary/50 hover:bg-primary/5 disabled:cursor-not-allowed disabled:opacity-60',
                    isBuying && 'border-primary/50 bg-primary/5 opacity-100 disabled:opacity-100'
                  )}
                >
                  <div className='min-w-0'>
                    <p className='font-semibold'>
                      {tp('aiCredits.pack', pack.credits, { price: usd.format(pack.priceUsd / 100) })}
                    </p>
                    <p className='text-xs text-muted-foreground'>
                      {tp('aiCredits.packActions', pack.approxActions)} · {t('aiCredits.validFor')}
                    </p>
                  </div>
                  {isBuying ? (
                    <Loader2 size={16} className='shrink-0 animate-spin text-primary' />
                  ) : (
                    <Sparkles size={16} className='shrink-0 text-primary' />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default PacksDialog;
