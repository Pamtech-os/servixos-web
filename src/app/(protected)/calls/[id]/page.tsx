import type { Metadata } from 'next';
import CallRoom from '@/views/CallRoom';
import { buildPageMetadata } from '@/common/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Team Call',
  path: '/calls',
  description: 'Join your team conference call.',
});

export default function CallRoomPage() {
  return <CallRoom />;
}
