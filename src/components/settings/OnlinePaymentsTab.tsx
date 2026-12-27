'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CircleAlert, CreditCard, ExternalLink, Loader2 } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import { useAccess } from '@/hooks/permissions/use-access';
import { ONLINE_PAYMENTS_KEY, useOnlinePaymentsStatus } from '@/hooks/queries/use-online-payments';
import { useConnectStripe } from '@/hooks/mutations/use-online-payments';
import { getApiErrorMessage } from '@/common/network/http-client';
import type { OnlinePaymentsStatus } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const STATUS_COPY: Record<OnlinePaymentsStatus, { body: TranslationKey; action: TranslationKey }> = {
  not_connected: { body: 'onlinePayments.notConnected', action: 'onlinePayments.connect' },
  pending: { body: 'onlinePayments.pending', action: 'onlinePayments.continueSetup' },
  restricted: { body: 'onlinePayments.restricted', action: 'onlinePayments.updateDetails' },
  active: { body: 'onlinePayments.active', action: 'onlinePayments.openDashboard' },
};

const OnlinePaymentsTab = () => {
  const t = useT();
  const queryClient = useQueryClient();
  const { isOwner } = useAccess();
  const { data, isLoading, isError, error, refetch } = useOnlinePaymentsStatus();
  const connect = useConnectStripe();

  const startConnect = () =>
    connect.mutate(undefined, {
      onError: (err) => toast.error(getApiErrorMessage(err)),
    });

  // Stripe sends the owner back with &onboarding=return when done, or =refresh if the link expired.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const onboarding = params.get('onboarding');
    if (!onboarding) return;
    // Drop the flag first so a remount (or StrictMode's second run) doesn't repeat this.
    params.delete('onboarding');
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    void queryClient.invalidateQueries({ queryKey: [ONLINE_PAYMENTS_KEY] });
    if (onboarding === 'refresh' && isOwner) startConnect();
    // Runs once on arrival from Stripe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className='h-6 w-48' />
          <Skeleton className='h-4 w-full max-w-md' />
        </CardHeader>
        <CardContent>
          <Skeleton className='h-10 w-40' />
        </CardContent>
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <CardContent className='flex flex-col items-center gap-3 py-10 text-center'>
          <p className='text-sm text-muted-foreground'>{getApiErrorMessage(error)}</p>
          <Button variant='outline' size='sm' onClick={() => void refetch()}>
            {t('onlinePayments.tryAgain')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const copy = data.supported ? STATUS_COPY[data.status] : null;
  const isActive = data.supported && data.status === 'active';

  return (
    <Card>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          <CreditCard className='h-5 w-5 text-primary' />
          {t('onlinePayments.title')}
          {isActive && (
            <span className='inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-500'>
              <CheckCircle2 className='h-3.5 w-3.5' /> Stripe
            </span>
          )}
        </CardTitle>
        <CardDescription
          className={cn(
            'flex items-start gap-2',
            data.supported && data.status === 'restricted' && 'text-amber-500'
          )}
        >
          {data.supported && data.status === 'restricted' && (
            <CircleAlert className='mt-0.5 h-4 w-4 shrink-0' />
          )}
          {copy ? t(copy.body) : t('onlinePayments.unsupported')}
        </CardDescription>
      </CardHeader>

      {copy && isOwner && (
        <CardContent>
          {isActive ? (
            data.dashboardUrl && (
              <Button asChild variant='outline'>
                <a href={data.dashboardUrl} target='_blank' rel='noopener noreferrer'>
                  {t(copy.action)} <ExternalLink className='h-4 w-4' />
                </a>
              </Button>
            )
          ) : (
            <Button
              onClick={startConnect}
              disabled={connect.isPending || connect.isSuccess}
              className='gradient-bg text-primary-foreground'
            >
              {(connect.isPending || connect.isSuccess) && <Loader2 className='h-4 w-4 animate-spin' />}
              {t(copy.action)}
            </Button>
          )}
        </CardContent>
      )}
    </Card>
  );
};

export default OnlinePaymentsTab;
