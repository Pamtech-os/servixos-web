import type { WebsiteImport } from '@/lib/api-client';
import type { useT } from '@/i18n/I18nProvider';

// Interim chat notes for side-panel actions; the server's own wording replaces them on the next
// session fetch, so these only need to read well for a moment.

export const websiteImportNote = (
  { status, domain }: Pick<WebsiteImport, 'status' | 'domain'>,
  t: ReturnType<typeof useT>
) => {
  switch (status) {
    case 'ready':
      return t('chatNote.importReady', { domain });
    case 'partial':
      return t('chatNote.importPartial', { domain });
    default:
      return t('chatNote.importFailed', { domain });
  }
};
