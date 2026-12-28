'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Power, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/I18nProvider';
import { APP_ACCESS_KEY } from '@/hooks/queries/use-app-access';

/** Full screen shown while an admin has shut the web app down. Nobody is signed out. */
export default function AppUnavailable({ notice }: { notice: string | null }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [checking, setChecking] = useState(false);

  const retry = async () => {
    setChecking(true);
    try {
      await queryClient.refetchQueries({ queryKey: [APP_ACCESS_KEY] });
    } finally {
      setChecking(false);
    }
  };

  return (
    <main className='flex min-h-dvh items-center justify-center bg-background p-6'>
      <div role='alert' className='flex max-w-md flex-col items-center gap-4 text-center'>
        <div className='flex h-14 w-14 items-center justify-center rounded-full bg-muted'>
          <Power className='h-7 w-7 text-muted-foreground' aria-hidden='true' />
        </div>
        <h1 className='font-display text-2xl font-semibold'>{t('appAccess.unavailableTitle')}</h1>
        <p className='text-sm text-muted-foreground'>{t('appAccess.unavailableBody')}</p>
        {notice && (
          <p className='w-full whitespace-pre-line break-words rounded-lg border bg-muted/40 p-4 text-sm'>
            {notice}
          </p>
        )}
        <Button onClick={() => void retry()} disabled={checking} className='gap-2'>
          <RefreshCw className={checking ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} aria-hidden='true' />
          {t('appAccess.retry')}
        </Button>
      </div>
    </main>
  );
}
