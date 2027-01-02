import { Suspense } from 'react';
import type { Metadata } from 'next';
import Teams from '@/views/Teams';
import { buildPageMetadata } from '@/common/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Teams',
  path: '/teams',
  description: 'Coordinate team schedules, communication, and assignments.',
});

export default function TeamsPage() {
  // Teams reads ?tab= with useSearchParams, which needs a Suspense boundary on a static page.
  return (
    <Suspense fallback={null}>
      <Teams />
    </Suspense>
  );
}
