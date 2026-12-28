'use client';

import { CheckCircle2, ExternalLink, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/I18nProvider';

export interface SavedNotice {
  /** What was saved, e.g. "Booking form saved!". */
  title: string;
  /** When it was saved (ms), shown so a second save is visibly new. */
  at: number;
}

interface WebsiteSavedNoticeProps {
  notice: SavedNotice;
  isPublished: boolean;
  websiteUrl?: string | null;
  onDismiss: () => void;
}

/**
 * Pinned to the top of My Website after a save: confirms it and says when the live site shows
 * it. The public site is not cached, so a published site shows a change on its next page load.
 */
export default function WebsiteSavedNotice({
  notice,
  isPublished,
  websiteUrl,
  onDismiss,
}: WebsiteSavedNoticeProps) {
  const t = useT();
  const time = new Date(notice.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      role='status'
      aria-live='polite'
      className='sticky top-2 z-30 flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-50 p-4 text-emerald-900 shadow-md dark:bg-emerald-950 dark:text-emerald-100'
    >
      <CheckCircle2 size={20} className='mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400' />
      <div className='min-w-0 flex-1 space-y-1'>
        <p className='font-semibold'>
          {notice.title} <span className='text-xs font-normal opacity-75'>· {time}</span>
        </p>
        <p className='text-sm'>
          {isPublished ? t('website.savedLiveEta') : t('website.savedDraftEta')}
        </p>
        {isPublished && websiteUrl && (
          <a
            href={`https://${websiteUrl}`}
            target='_blank'
            rel='noreferrer'
            className='inline-flex items-center gap-1 text-sm font-medium underline underline-offset-2'
          >
            <ExternalLink size={14} /> {t('website.savedOpenSite')}
          </a>
        )}
      </div>
      <Button
        variant='ghost'
        size='icon'
        className='h-7 w-7 shrink-0'
        onClick={onDismiss}
        aria-label={t('website.savedDismiss')}
      >
        <X size={16} />
      </Button>
    </div>
  );
}
