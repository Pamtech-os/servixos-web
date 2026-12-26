import { Suspense } from 'react';
import type { Metadata } from 'next';
import Settings from '@/views/Settings';
import { buildPageMetadata } from '@/common/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Settings',
  path: '/settings',
  description: 'Configure your account, preferences, and office behavior.',
});

export default function SettingsPage() {
  // Settings reads ?tab= with useSearchParams, which a statically rendered page must suspend on.
  return (
    <Suspense>
      <Settings />
    </Suspense>
  );
}
