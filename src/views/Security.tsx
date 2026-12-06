'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import TwoFactorCard from '@/components/two-factor/TwoFactorCard';

const Security = () => {
  const router = useRouter();
  const [autoOpenSetup, setAutoOpenSetup] = useState(false);

  // `?setup=1` (from the 2FA banner) opens the setup dialog; drop it so a refresh doesn't.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('setup') !== '1') return;
    setAutoOpenSetup(true);
    router.replace('/security');
  }, [router]);

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-bold tracking-tight'>Security</h1>
        <p className='text-muted-foreground'>
          Protect your account with two-factor authentication.
        </p>
      </div>
      <TwoFactorCard autoOpenSetup={autoOpenSetup} />
    </div>
  );
};

export default Security;
