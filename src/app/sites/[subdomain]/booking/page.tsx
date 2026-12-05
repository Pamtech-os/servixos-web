import { notFound } from 'next/navigation';
import { getWebsiteData } from '../get-website-data';
import BookingFormClient from './booking-form-client';

export default async function BookingPage({
  params,
}: {
  params: Promise<{ subdomain: string }>;
}) {
  const { subdomain } = await params;
  const site = await getWebsiteData(subdomain);
  if (!site) notFound();

  return (
    <BookingFormClient data={site.data} subdomain={subdomain} isPreview={site.isPreview} />
  );
}
