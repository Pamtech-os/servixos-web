import type { Metadata } from 'next';
import Contracts from '@/views/Contracts';
import { buildPageMetadata } from '@/common/seo/metadata';

export const metadata: Metadata = buildPageMetadata({
  title: 'Contracts',
  path: '/contracts',
  description: 'Review, sign and send the contracts for your jobs.',
});

export default function ContractsPage() {
  return <Contracts />;
}
