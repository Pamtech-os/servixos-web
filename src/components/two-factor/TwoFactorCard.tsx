'use client';

import { useT } from '@/i18n/I18nProvider';
import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  AlertTriangle,
  KeyRound,
  ScanLine,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useTwoFactorStatus } from '@/hooks/queries/use-two-factor';
import { LOW_RECOVERY_CODES_THRESHOLD } from '@/lib/api-client';
import SetupTwoFactorDialog from './SetupTwoFactorDialog';
import DisableTwoFactorDialog from './DisableTwoFactorDialog';
import RegenerateRecoveryCodesDialog from './RegenerateRecoveryCodesDialog';

type DialogName = 'setup' | 'disable' | 'regenerate';

const HOW_IT_WORKS = [
  {
    icon: Smartphone,
    title: 'twoFactor.howInstall',
    description: 'twoFactor.howInstallBody',
  },
  {
    icon: ScanLine,
    title: 'twoFactor.howScan',
    description: 'twoFactor.howScanBody',
  },
  {
    icon: KeyRound,
    title: 'twoFactor.howSave',
    description: 'twoFactor.howSaveBody',
  },
] as const;

function lowCodesMessage(remaining: number, t: ReturnType<typeof useT>): string {
  if (remaining === 0) return t('twoFactor.noCodesLeft');
  return t(remaining === 1 ? 'twoFactor.fewCodesOne' : 'twoFactor.fewCodesOther', {
    count: remaining,
  });
}

interface TwoFactorCardProps {
  /** Opens the setup dialog once status confirms 2FA is off. */
  autoOpenSetup?: boolean;
}

const TwoFactorCard = ({ autoOpenSetup = false }: TwoFactorCardProps) => {
  const t = useT();
  const { data: status, isLoading, isError, error, refetch } = useTwoFactorStatus();
  const [openDialog, setOpenDialog] = useState<DialogName | null>(null);
  // Bumped on every open so each dialog remounts with fresh state.
  const [dialogKey, setDialogKey] = useState(0);
  const hasAutoOpenedRef = useRef(false);

  const open = (name: DialogName) => {
    setDialogKey((k) => k + 1);
    setOpenDialog(name);
  };

  useEffect(() => {
    if (!autoOpenSetup || hasAutoOpenedRef.current || !status || status.enabled) return;
    hasAutoOpenedRef.current = true;
    setDialogKey((k) => k + 1);
    setOpenDialog('setup');
  }, [autoOpenSetup, status]);
  const dialogProps = (name: DialogName) => ({
    open: openDialog === name,
    onOpenChange: (next: boolean) => setOpenDialog(next ? name : null),
  });

  const isLow = Boolean(
    status?.enabled && status.recoveryCodesRemaining <= LOW_RECOVERY_CODES_THRESHOLD
  );

  return (
    <>
      <Card>
        <CardHeader>
          <div className='flex flex-wrap items-center gap-2'>
            <CardTitle>{t('twoFactor.title')}</CardTitle>
            {status && (
              <Badge variant={status.enabled ? 'default' : 'secondary'}>
                {status.enabled ? t('twoFactor.on') : t('twoFactor.off')}
              </Badge>
            )}
          </div>
          <CardDescription>
            {t('twoFactor.cardDescription')}
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          {isLoading ? (
            <div className='space-y-3'>
              <Skeleton className='h-4 w-64' />
              <Skeleton className='h-10 w-40' />
            </div>
          ) : isError || !status ? (
            <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
              <p className='text-sm text-destructive'>{getApiErrorMessage(error)}</p>
              <Button variant='outline' size='sm' onClick={() => void refetch()}>
                {t('twoFactor.tryAgain')}
              </Button>
            </div>
          ) : status.enabled ? (
            <>
              <div className='space-y-1 text-sm text-muted-foreground'>
                {status.enabledAt && (
                  <p>
                    {t('twoFactor.turnedOn', { date: format(new Date(status.enabledAt), 'PP') })}
                  </p>
                )}
                <p>{t('twoFactor.codesLeft', { remaining: status.recoveryCodesRemaining })}</p>
                <p className='text-xs'>
                  {t('twoFactor.enabledHelp', { use: t('twoFactor.useRecovery') })}
                </p>
              </div>

              {isLow && (
                <div
                  role='alert'
                  className='flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300'
                >
                  <AlertTriangle size={16} className='mt-0.5 shrink-0' />
                  <span>
                    {lowCodesMessage(status.recoveryCodesRemaining, t)}
                  </span>
                </div>
              )}

              <div className='flex flex-col gap-2 sm:flex-row'>
                <Button variant='outline' onClick={() => open('regenerate')}>
                  <KeyRound size={14} /> {t('twoFactor.newCodes')}
                </Button>
                <Button
                  variant='outline'
                  className='text-destructive hover:text-destructive'
                  onClick={() => open('disable')}
                >
                  <ShieldOff size={14} /> {t('twoFactor.turnOff')}
                </Button>
              </div>
            </>
          ) : (
            <>
              <ol className='grid gap-3 sm:grid-cols-3'>
                {HOW_IT_WORKS.map((item, i) => (
                  <li key={item.title} className='rounded-lg border border-border bg-muted/20 p-3'>
                    <div className='mb-1.5 flex items-center gap-2'>
                      <span className='flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary'>
                        {i + 1}
                      </span>
                      <item.icon size={14} className='text-muted-foreground' />
                    </div>
                    <p className='text-sm font-medium'>{t(item.title)}</p>
                    <p className='text-xs text-muted-foreground'>{t(item.description)}</p>
                  </li>
                ))}
              </ol>
              <Button onClick={() => open('setup')} className='w-full sm:w-auto'>
                <ShieldCheck size={14} /> {t('twoFactor.setUp')}
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <SetupTwoFactorDialog key={`setup-${dialogKey}`} {...dialogProps('setup')} />
      <DisableTwoFactorDialog key={`disable-${dialogKey}`} {...dialogProps('disable')} />
      <RegenerateRecoveryCodesDialog
        key={`regenerate-${dialogKey}`}
        {...dialogProps('regenerate')}
      />
    </>
  );
};

export default TwoFactorCard;
