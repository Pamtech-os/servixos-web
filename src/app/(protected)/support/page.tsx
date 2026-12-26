import { Suspense } from 'react';
import type { Metadata } from 'next';
import Support from '@/views/Support';
import { buildPageMetadata } from '@/common/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Support',
  path: '/support',
  description: 'Submit and track support tickets for your business.',
});

export default function SupportPage() {
  // The view reads its deep link with useSearchParams, which a statically rendered page must suspend on.
  return (
    <Suspense>
      <Support />
    </Suspense>
  );
}
