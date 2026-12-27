'use client';

import Link from 'next/link';
import { ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/I18nProvider';

/** Shown in place of a page the user's role does not include (a 403 in the app). */
export default function AccessDenied() {
  const t = useT();
  return (
    <div
      role='alert'
      className='mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center'
    >
      <div className='flex h-14 w-14 items-center justify-center rounded-full bg-muted'>
        <ShieldOff className='h-7 w-7 text-muted-foreground' aria-hidden='true' />
      </div>
      <h1 className='text-xl font-semibold'>{t('accessDenied.title')}</h1>
      <p className='text-sm text-muted-foreground'>{t('accessDenied.body')}</p>
      <Button asChild>
        <Link href='/dashboard'>{t('accessDenied.back')}</Link>
      </Button>
    </div>
  );
}
