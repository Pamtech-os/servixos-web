import { Suspense } from 'react';
import type { Metadata } from 'next';
import Requests from '@/views/Requests';
import { buildPageMetadata } from '@/common/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Requests',
  path: '/requests',
  description: 'Review and process incoming service requests efficiently.',
});

export default function RequestsPage() {
  // The view reads its deep link with useSearchParams, which a statically rendered page must suspend on.
  return (
    <Suspense>
      <Requests />
    </Suspense>
  );
}
