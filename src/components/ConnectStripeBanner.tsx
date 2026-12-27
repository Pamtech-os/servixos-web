'use client';

import { ArrowRight, CircleAlert, CreditCard } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { toast } from '@/components/ui/sonner';
import { useAccess } from '@/hooks/permissions/use-access';
import { useOnlinePaymentsStatus } from '@/hooks/queries/use-online-payments';
import { useConnectStripe } from '@/hooks/mutations/use-online-payments';
import { getApiErrorMessage } from '@/common/network/http-client';
import type { OnlinePaymentsStatus } from '@/lib/api-client';

type OpenStatus = Exclude<OnlinePaymentsStatus, 'active'>;

const COPY: Record<OpenStatus, { title: TranslationKey; body: TranslationKey; action: TranslationKey }> = {
  not_connected: {
    title: 'onlinePayments.bannerConnectTitle',
    body: 'onlinePayments.bannerConnectBody',
    action: 'onlinePayments.connect',
  },
  pending: {
    title: 'onlinePayments.bannerPendingTitle',
    body: 'onlinePayments.bannerPendingBody',
    action: 'onlinePayments.continueSetup',
  },
  restricted: {
    title: 'onlinePayments.bannerRestrictedTitle',
    body: 'onlinePayments.bannerRestrictedBody',
    action: 'onlinePayments.updateDetails',
  },
};

/**
 * Until Stripe is active, clients can't pay payment links, so the owner sees this on every page.
 * It can't be dismissed: it goes away only once Stripe reports the account active. Hidden where
 * the country has no gateway (those businesses record payments by hand) and for employees, who
 * can't connect the account.
 */
const ConnectStripeBanner = () => {
  const t = useT();
  const { isOwner, isResolving } = useAccess();
  const enabled = isOwner && !isResolving;
  const { data } = useOnlinePaymentsStatus(enabled);
  const connect = useConnectStripe();

  if (!enabled || !data?.supported || data.status === 'active') return null;

  const copy = COPY[data.status];
  const busy = connect.isPending || connect.isSuccess;

  return (
    <div
      role='alert'
      className='flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-primary/30 bg-gradient-to-r from-primary/15 via-primary/10 to-secondary/10 px-3 py-2.5 text-xs sm:flex-nowrap sm:px-4 sm:text-sm'
    >
      <span className='flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-primary'>
        {data.status === 'restricted' ? <CircleAlert size={16} /> : <CreditCard size={16} />}
      </span>
      <p className='min-w-0 flex-1 text-muted-foreground'>
        <span className='font-semibold text-foreground'>{t(copy.title)}</span>{' '}
        <span className='hidden sm:inline'>{t(copy.body)}</span>
      </p>
      <button
        type='button'
        disabled={busy}
        onClick={() => connect.mutate(undefined, { onError: (err) => toast.error(getApiErrorMessage(err)) })}
        className='gradient-bg inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60 sm:text-sm'
      >
        {t(copy.action)} <ArrowRight size={14} className='rtl:rotate-180' />
      </button>
    </div>
  );
};

export default ConnectStripeBanner;
