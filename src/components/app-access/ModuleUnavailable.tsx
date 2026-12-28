'use client';

import Link from 'next/link';
import { PowerOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/I18nProvider';

/** Shown in place of a page whose module an admin has switched off. */
export default function ModuleUnavailable() {
  const t = useT();
  return (
    <div role='alert' className='mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center'>
      <div className='flex h-14 w-14 items-center justify-center rounded-full bg-muted'>
        <PowerOff className='h-7 w-7 text-muted-foreground' aria-hidden='true' />
      </div>
      <h1 className='text-xl font-semibold'>{t('appAccess.moduleTitle')}</h1>
      <p className='text-sm text-muted-foreground'>{t('appAccess.moduleBody')}</p>
      <Button asChild>
        <Link href='/dashboard'>{t('accessDenied.back')}</Link>
      </Button>
    </div>
  );
}
