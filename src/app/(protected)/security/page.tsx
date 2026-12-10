import type { Metadata } from 'next';
import Security from '@/views/Security';
import { buildPageMetadata } from '@/common/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Security',
  path: '/security',
  description: 'Manage two-factor authentication for your account.',
});

export default function SecurityPage() {
  return <Security />;
}
