'use client';

import { useSafeT } from '@/i18n/I18nProvider';
import { useEffect } from 'react';
import ErrorPage from '@/views/ErrorPage';

export default function GlobalError({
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

  const errorMessage =
    process.env.NODE_ENV === 'development'
      ? error.message
      : error.digest
        ? t('errorPage.reference', { ref: error.digest })
        : undefined;

  return (
    <ErrorPage
      description={t('errorPage.loadBody')}
      errorCode='500'
      errorMessage={errorMessage}
      onRetry={reset}
    />
  );
}
