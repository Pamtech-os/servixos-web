'use client';

import { usePathname } from 'next/navigation';

interface NavLinksProps {
  hasAbout: boolean;
  hasGallery: boolean;
  linkClassName: string;
}

export default function NavLinks({ hasAbout, hasGallery, linkClassName }: NavLinksProps) {
  // The sections live on the site's home page. A bare `#services` on /booking only changes the
  // fragment of the booking page, so subpages point at the home page instead. On the home page we keep
  // the bare fragment: it scrolls in place and keeps the `?preview=` query of a preview link.
  // endsWith covers both the subdomain path (/booking) and the dev path (/sites/<subdomain>/booking).
  const onSubpage = usePathname()?.endsWith('/booking') ?? false;
  const prefix = onSubpage ? './' : '';

  const links = [
    { label: 'Services', id: 'services' },
    ...(hasAbout ? [{ label: 'About', id: 'about' }] : []),
    ...(hasGallery ? [{ label: 'Gallery', id: 'gallery' }] : []),
    { label: 'Contact', id: 'contact' },
  ];

  return (
    <nav className='hidden items-center gap-7 sm:flex'>
      {links.map(({ label, id }) => (
        <a key={id} href={`${prefix}#${id}`} className={linkClassName}>
          {label}
        </a>
      ))}
    </nav>
  );
}
