'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActiveCall } from '@/hooks/queries/use-active-call';

/**
 * Shown on every page while a team call is running, so anyone can join from
 * wherever they are. Hidden on the call page itself.
 */
const ActiveCallBanner = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { data: call } = useActiveCall();

  if (!call || pathname?.startsWith('/calls/')) return null;

  const count = call.participants.length;
  return (
    <div className='flex flex-col gap-2 border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm sm:flex-row sm:items-center sm:justify-between'>
      <p className='flex items-center gap-2 font-medium text-emerald-800 dark:text-emerald-300'>
        <span className='relative flex h-2.5 w-2.5'>
          <span className='absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75' />
          <span className='relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500' />
        </span>
        {call.startedByName} started a team call
        {count > 0 && ` · ${count} ${count === 1 ? 'person' : 'people'} in it`}
      </p>
      <Button
        size='sm'
        className='h-8 gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700'
        onClick={() => router.push(`/calls/${call.id}`)}
      >
        <Video size={14} /> Join call
      </Button>
    </div>
  );
};

export default ActiveCallBanner;
