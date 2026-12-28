import { notFound } from 'next/navigation';
import { getWebsiteData } from '../get-website-data';
import BookingFormClient from './booking-form-client';

const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Maps the service a "Book Now" link carried to one of the form's options, ignoring case and
 * spacing, since card names and the owner's dropdown options are edited separately. A name the
 * dropdown doesn't offer (disabled or renamed) leaves the field empty. O(n) over the options.
 */
function matchService(requested: string | string[] | undefined, options: string[]): string {
  const name = Array.isArray(requested) ? requested[0] : requested;
  if (!name) return '';
  const target = normalize(name);
  return options.find((opt) => normalize(opt) === target) ?? '';
}

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ subdomain: string }>;
  searchParams: Promise<{ service?: string | string[] }>;
}) {
  const [{ subdomain }, { service }] = await Promise.all([params, searchParams]);
  const site = await getWebsiteData(subdomain);
  if (!site) notFound();

  const { business } = site.data;
  const initialService = matchService(service, business.bookingServices ?? business.services);

  return (
    <BookingFormClient
      data={site.data}
      subdomain={subdomain}
      isPreview={site.isPreview}
      initialService={initialService}
    />
  );
}
