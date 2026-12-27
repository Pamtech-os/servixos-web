'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BatteryWarning, Sparkles } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';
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
import { toast } from '@/components/ui/sonner';
import PacksDialog from '@/components/ai-credits/PacksDialog';
import StartSubscriptionNow from '@/components/ai-credits/StartSubscriptionNow';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { useAiCreditsSummary } from '@/hooks/queries/use-ai-credits';
import { useRefreshAiCredits } from '@/hooks/mutations/use-ai-credits';
import {
  getAiCreditsExhaustedInfo,
  type AiCreditsExhaustedInfo,
} from '@/common/network/http-client';
import { apiEvents } from '@/lib/api-events';
import { openSettingsTab } from '@/lib/open-settings-tab';

const EMPLOYEE_TOAST_ID = 'ai-credits-exhausted';

/**
 * Answers every 402 AI_CREDITS_EXHAUSTED from a charged AI route, wherever it came from. The
 * business shares one balance, so employees hit it too: they get a notice, the owner a dialog
 * that offers a pack, or during the trial, starting the subscription.
 */
const AiCreditsExhaustedHandler = () => {
  const t = useT();
  const router = useRouter();
  const { auth } = useAuth();
  const isOwner = auth.userRole === 'owner';
  const { profile, sub } = useSubscription();
  const refreshCredits = useRefreshAiCredits();
  const [info, setInfo] = useState<AiCreditsExhaustedInfo | null>(null);
  const [packsOpen, setPacksOpen] = useState(false);
  // Employees can't read the summary (403); the owner's tells us about the trial and packs.
  const { data: summary } = useAiCreditsSummary(isOwner && !!info);

  const timeZone = profile?.timezone;
  const resetText = useCallback(
    (resetsAt: string | null) =>
      resetsAt ? t('aiCredits.outBody', { date: formatBusinessDate(resetsAt, timeZone) }) : null,
    [t, timeZone]
  );

  useEffect(
    () =>
      apiEvents.on('AI_CREDITS_EXHAUSTED', (error) => {
        const next = getAiCreditsExhaustedInfo(error);
        if (!next) return;
        if (isOwner) {
          refreshCredits();
          setInfo(next);
          return;
        }
        toast.error(next.message, {
          id: EMPLOYEE_TOAST_ID,
          description: resetText(next.resetsAt) ?? undefined,
        });
      }),
    [isOwner, refreshCredits, resetText]
  );

  const close = () => setInfo(null);
  const isTrial = summary?.isTrial ?? sub?.status === 'trialing';
  const canPurchase = !isTrial && (summary?.canPurchase ?? info?.canPurchase ?? false);
  const body = info ? resetText(info.resetsAt) : null;

  return (
    <>
      <Dialog open={!!info} onOpenChange={(open) => !open && close()}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <span className='mb-1 flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive'>
              <BatteryWarning size={20} />
            </span>
            <DialogTitle>{t('aiCredits.outTitle')}</DialogTitle>
            {body && <DialogDescription>{body}</DialogDescription>}
          </DialogHeader>
          <DialogFooter className='gap-2 sm:items-start sm:justify-between sm:gap-2'>
            <Button
              variant='ghost'
              onClick={() => {
                close();
                openSettingsTab(router, 'ai-credits');
              }}
            >
              {t('aiCredits.tab')}
            </Button>
            {isTrial ? (
              <StartSubscriptionNow size='default' onStarted={close} />
            ) : canPurchase ? (
              <Button
                className='gradient-bg border-0 text-white'
                onClick={() => {
                  close();
                  setPacksOpen(true);
                }}
              >
                <Sparkles /> {t('aiCredits.buy')}
              </Button>
            ) : (
              <Button variant='outline' onClick={close}>
                {t('aiCredits.close')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {isOwner && <PacksDialog open={packsOpen} onOpenChange={setPacksOpen} />}
    </>
  );
};

export default AiCreditsExhaustedHandler;
