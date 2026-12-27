'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { useSafeT } from '@/i18n/I18nProvider';

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useSafeT();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className='flex min-h-[400px] flex-col items-center justify-center gap-4 text-center'>
      <h2 className='text-lg font-semibold'>{t('errorPage.title')}</h2>
      <p className='max-w-sm text-sm text-muted-foreground'>
        {t('errorPage.retryBody')}
      </p>
      <Button onClick={reset}>{t('errorPage.tryAgain')}</Button>
    </div>
  );
}
