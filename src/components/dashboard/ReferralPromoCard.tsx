'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Gift, Link2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from '@/components/ui/sonner';
import { useAccess } from '@/hooks/permissions/use-access';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { useReferralSummary } from '@/hooks/queries/use-referrals';
import { useT } from '@/i18n/I18nProvider';
import { openSettingsTab } from '@/lib/open-settings-tab';

const DISMISS_KEY_PREFIX = 'servixos-referral-promo-dismissed:';

const readDismissed = (businessId: string) => {
  try {
    return localStorage.getItem(DISMISS_KEY_PREFIX + businessId) === '1';
  } catch {
    return false;
  }
};

/**
 * Tells owners about the referral program from the dashboard, since it otherwise lives only
 * under Settings. Hidden once dismissed (per business, on this device) or while referrals are paused.
 */
const ReferralPromoCard = () => {
  const t = useT();
  const router = useRouter();
  const { isOwner } = useAccess();
  const { businessId } = useBusinessAuth();
  const { data: summary } = useReferralSummary(isOwner);
  // Server render reads false, but the card needs query data so it never renders there.
  const [dismissed, setDismissed] = useState(() => readDismissed(businessId));

  if (!isOwner || !summary?.terms.enabled || dismissed) return null;

  const percents = {
    referee: summary.terms.refereeDiscountPercent,
    reward: summary.terms.referrerRewardPercent,
  };

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY_PREFIX + businessId, '1');
    } catch {
      // Private mode: hidden until the page reloads
    }
    setDismissed(true);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(summary.shareUrl);
      toast.success(t('referrals.linkCopied'));
    } catch {
      toast.error(t('referrals.copyFailed'));
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <Card className='relative overflow-hidden border-primary/30 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent'>
        <CardContent className='flex flex-col gap-4 p-4 pe-12 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex items-start gap-3'>
            <span className='flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary'>
              <Gift className='h-5 w-5' />
            </span>
            <div>
              <p className='font-semibold'>{t('referrals.title', percents)}</p>
              <p className='text-sm text-muted-foreground'>{t('referrals.promoBody', percents)}</p>
            </div>
          </div>
          <div className='flex shrink-0 flex-wrap gap-2 sm:flex-nowrap'>
            <Button size='sm' className='gradient-bg text-primary-foreground' onClick={() => void copyLink()}>
              <Link2 className='h-4 w-4' /> {t('referrals.copyLink')}
            </Button>
            <Button size='sm' variant='outline' onClick={() => openSettingsTab(router, 'referrals')}>
              {t('referrals.viewReferrals')} <ArrowRight className='h-4 w-4 rtl:rotate-180' />
            </Button>
          </div>
        </CardContent>
        <Button
          variant='ghost'
          size='icon'
          className='absolute end-2 top-2 h-8 w-8 text-muted-foreground'
          onClick={dismiss}
          aria-label={t('referrals.dismissPromo')}
        >
          <X className='h-4 w-4' />
        </Button>
      </Card>
    </motion.div>
  );
};

export default ReferralPromoCard;
