'use client';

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
    title: 'Install an app',
    description: 'Google Authenticator, Microsoft Authenticator, Authy or 1Password, all free.',
  },
  {
    icon: ScanLine,
    title: 'Scan the QR code',
    description: 'We walk you through it. Then enter the 6-digit code the app shows.',
  },
  {
    icon: KeyRound,
    title: 'Save recovery codes',
    description: 'Backup codes that get you in if you ever lose your phone.',
  },
] as const;

function lowCodesMessage(remaining: number): string {
  if (remaining === 0) {
    return 'You have no recovery codes left. Get new ones so you can still sign in if you lose your phone.';
  }
  return `Only ${remaining} recovery ${remaining === 1 ? 'code' : 'codes'} left. Get a new set soon.`;
}

interface TwoFactorCardProps {
  /** Opens the setup dialog once status confirms 2FA is off. */
  autoOpenSetup?: boolean;
}

const TwoFactorCard = ({ autoOpenSetup = false }: TwoFactorCardProps) => {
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
            <CardTitle>Two-factor authentication</CardTitle>
            {status && (
              <Badge variant={status.enabled ? 'default' : 'secondary'}>
                {status.enabled ? 'On' : 'Off'}
              </Badge>
            )}
          </div>
          <CardDescription>
            Adds a second step when you sign in: after your password, you enter a 6-digit code
            from an app on your phone. Even if someone learns your password, they can&apos;t get
            in without your phone.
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
                Try again
              </Button>
            </div>
          ) : status.enabled ? (
            <>
              <div className='space-y-1 text-sm text-muted-foreground'>
                {status.enabledAt && (
                  <p>Turned on {format(new Date(status.enabledAt), 'd MMM yyyy')}.</p>
                )}
                <p>{status.recoveryCodesRemaining} of 10 recovery codes left.</p>
                <p className='text-xs'>
                  Each sign-in asks for the 6-digit code from your app. Lost your phone? Tap
                  &ldquo;Use a recovery code&rdquo; on the sign-in screen.
                </p>
              </div>

              {isLow && (
                <div
                  role='alert'
                  className='flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300'
                >
                  <AlertTriangle size={16} className='mt-0.5 shrink-0' />
                  <span>
                    {lowCodesMessage(status.recoveryCodesRemaining)}
                  </span>
                </div>
              )}

              <div className='flex flex-col gap-2 sm:flex-row'>
                <Button variant='outline' onClick={() => open('regenerate')}>
                  <KeyRound size={14} /> New recovery codes
                </Button>
                <Button
                  variant='outline'
                  className='text-destructive hover:text-destructive'
                  onClick={() => open('disable')}
                >
                  <ShieldOff size={14} /> Turn off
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
                    <p className='text-sm font-medium'>{item.title}</p>
                    <p className='text-xs text-muted-foreground'>{item.description}</p>
                  </li>
                ))}
              </ol>
              <Button onClick={() => open('setup')} className='w-full sm:w-auto'>
                <ShieldCheck size={14} /> Set up two-factor authentication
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
