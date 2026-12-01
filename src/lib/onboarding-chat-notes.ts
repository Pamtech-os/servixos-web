import type { WebsiteImport } from '@/lib/api-client';

// Interim chat notes for side-panel actions; the server's own wording replaces them on the next
// session fetch, so these only need to read well for a moment.

export const websiteImportNote = ({ status, domain }: Pick<WebsiteImport, 'status' | 'domain'>) => {
  switch (status) {
    case 'ready':
      return `Imported business details from ${domain}`;
    case 'partial':
      return `Imported some business details from ${domain}`;
    default:
      return `Tried to import ${domain}, but it couldn't be read`;
  }
};
