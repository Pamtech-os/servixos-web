'use client';

import type { TranslationKey } from '@/i18n/translate';
import { useT } from '@/i18n/I18nProvider';
import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Globe,
  Lightbulb,
  Loader2,
  Sparkles,
  Store,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useImportWebsite, useSetStartingPoint } from '@/hooks/mutations/use-onboarding';
import type {
  OnboardingSession,
  StartingPointInput,
  WebsiteImportFailureCode,
  WebsiteImportMissing,
} from '@/lib/api-client';
import { getApiErrorMessage } from '@/common/network/http-client';
import type { SendChatAction } from '@/hooks/use-onboarding-chat';
import { websiteImportNote } from '@/lib/onboarding-chat-notes';

interface Option {
  id: string;
  label: TranslationKey;
  icon: typeof Compass;
  input: StartingPointInput;
}

const OPTIONS: Option[] = [
  {
    id: 'website',
    label: 'onboarding.optWebsite',
    icon: Globe,
    input: { startingPoint: 'existing_business', hasWebsite: true },
  },
  {
    id: 'existing',
    label: 'onboarding.optExisting',
    icon: Building2,
    input: { startingPoint: 'existing_business', hasWebsite: false },
  },
  {
    id: 'idea',
    label: 'onboarding.optIdea',
    icon: Lightbulb,
    input: { startingPoint: 'has_idea', hasWebsite: false },
  },
  {
    id: 'exploring',
    label: 'onboarding.optExploring',
    icon: Compass,
    input: { startingPoint: 'no_idea', hasWebsite: false },
  },
];

// Typed rather than an action: the saved starting point still says "has a website".

const FAILURE_MESSAGES: Record<WebsiteImportFailureCode, TranslationKey> = {
  site_unreachable: 'onboarding.failUnreachable',
  no_business_content: 'onboarding.failNoContent',
  ai_unavailable: 'onboarding.failAiUnavailable',
  ai_declined: 'onboarding.failAiDeclined',
};

const MISSING_LABELS: Record<WebsiteImportMissing, TranslationKey> = {
  business_name: 'onboarding.missBusinessName',
  description: 'onboarding.missDescription',
  industry: 'onboarding.missIndustry',
  services: 'onboarding.missServices',
  pricing: 'onboarding.missPricing',
  target_customers: 'onboarding.missTargetCustomers',
  value_proposition: 'onboarding.missValueProposition',
  service_areas: 'onboarding.missServiceAreas',
  contact: 'onboarding.missContact',
};

const Intro = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className='space-y-3 text-center'>
    <div className='mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15'>
      <Sparkles className='h-6 w-6 text-primary' />
    </div>
    <div className='space-y-1'>
      <h2 className='font-display text-lg font-semibold'>{title}</h2>
      <p className='text-sm text-muted-foreground'>{children}</p>
    </div>
  </div>
);

interface SetupOpeningProps {
  firstName?: string;
  session: OnboardingSession | undefined;
  onSend: (message: string) => void;
  onAction: SendChatAction;
}

/**
 * The chat's empty state: asks whether the owner already has a website, and for those
 * who do, reads it to draft the profile before the conversation starts.
 */
const SetupOpening = ({ firstName, session, onSend, onAction }: SetupOpeningProps) => {
  const t = useT();
  const setStartingPoint = useSetStartingPoint();
  const importWebsite = useImportWebsite();
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const websiteImport = session?.websiteImport;
  const wantsImport = session?.startingPoint === 'existing_business' && session.hasWebsite === true;

  const choose = (option: Option) => {
    setError('');
    setStartingPoint.mutate(option.input, {
      // The website path stays here to collect the URL; `website_import` follows once it's read.
      onSuccess: () => {
        if (!option.input.hasWebsite) onAction({ type: 'starting_point' }, t('chatNote.startingPoint', { choice: t(option.label) }));
      },
      onError: (err) => setError(getApiErrorMessage(err)),
    });
  };

  const submitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setError('');
    importWebsite.mutate(url.trim(), {
      // A pending import is reported by the workspace when polling sees it finish.
      onSuccess: (result) => {
        if (result.status !== 'pending') onAction({ type: 'website_import' }, websiteImportNote(result, t));
      },
      onError: (err) => setError(getApiErrorMessage(err)),
    });
  };

  const errorText = error && <p className='text-center text-xs text-destructive'>{error}</p>;

  if (!wantsImport) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className='mx-auto flex max-w-md flex-col gap-4 py-8'
      >
        <Intro title={firstName ? t('onboarding.hiName', { name: firstName }) : t('onboarding.hi')}>
          {t('onboarding.openingBody')}
        </Intro>
        <div className='grid gap-2'>
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            const isPicked =
              setStartingPoint.isPending && setStartingPoint.variables === option.input;
            return (
              <button
                key={option.id}
                type='button'
                onClick={() => choose(option)}
                disabled={setStartingPoint.isPending}
                className='flex items-center gap-3 rounded-xl border border-border bg-card/60 px-4 py-3 text-start text-sm transition-colors hover:border-primary/50 hover:bg-primary/5 disabled:opacity-60'
              >
                {isPicked ? (
                  <Loader2 className='h-4 w-4 shrink-0 animate-spin text-primary' />
                ) : (
                  <Icon className='h-4 w-4 shrink-0 text-primary' />
                )}
                {t(option.label)}
              </button>
            );
          })}
        </div>
        {errorText}
      </motion.div>
    );
  }

  if (websiteImport?.status === 'pending') {
    return (
      <div className='mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center'>
        <Loader2 className='h-8 w-8 animate-spin text-primary' />
        <h2 className='font-display text-lg font-semibold'>{t('onboarding.reading')}</h2>
        <p className='text-sm text-muted-foreground'>
          {t('onboarding.readingBody', { domain: websiteImport.domain })}
        </p>
      </div>
    );
  }

  if (websiteImport?.status === 'ready' || websiteImport?.status === 'partial') {
    const missing = websiteImport.missing.map((m) => (MISSING_LABELS[m] ? t(MISSING_LABELS[m]) : m));
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className='mx-auto flex max-w-md flex-col items-center gap-4 py-8 text-center'
      >
        <CheckCircle2 className='h-10 w-10 text-emerald-500' />
        <div className='space-y-1'>
          <h2 className='font-display text-lg font-semibold'>
            {t('onboarding.readDone', { domain: websiteImport.domain })}
          </h2>
          <p className='text-sm text-muted-foreground'>
            {t('onboarding.readDoneBody', { check: t('profile.pleaseCheck') })}
          </p>
          {missing.length > 0 && (
            <p className='text-sm text-muted-foreground'>
              {t('onboarding.stillNeed', { fields: missing.join(', ') })}
            </p>
          )}
        </div>
        <Button
          // Only reachable when the import finished while the page was closed.
          onClick={() => onAction({ type: 'website_import' }, websiteImportNote(websiteImport, t))}
          className='gradient-bg gap-1.5 text-primary-foreground'
        >
          {t('onboarding.continueAssistant')} <ArrowRight className='h-4 w-4' />
        </Button>
      </motion.div>
    );
  }

  // No import yet, or the last one failed.
  const failure =
    websiteImport?.status === 'failed'
      ? t(FAILURE_MESSAGES[websiteImport.failureCode ?? 'site_unreachable'])
      : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className='mx-auto flex max-w-md flex-col gap-4 py-8'
    >
      <Intro title={t('onboarding.connectTitle')}>
        {t('onboarding.connectBody')}
      </Intro>
      {failure && (
        <p className='rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-400'>
          {failure}
        </p>
      )}
      <form onSubmit={submitUrl} className='flex gap-2'>
        <Input
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError('');
          }}
          placeholder='www.yourbusiness.com'
          inputMode='url'
          autoComplete='url'
          aria-label={t('onboarding.websiteAddress')}
          disabled={importWebsite.isPending}
        />
        <Button type='submit' className='shrink-0' disabled={!url.trim() || importWebsite.isPending}>
          {importWebsite.isPending && <Loader2 className='h-4 w-4 animate-spin' />}
          {t('onboarding.readSite')}
        </Button>
      </form>
      {errorText}
      <button
        type='button'
        onClick={() => onSend(t('onboarding.existingMessage'))}
        className='mx-auto flex items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline'
      >
        <Store className='h-3.5 w-3.5' /> {t('onboarding.tellInstead')}
      </button>
    </motion.div>
  );
};

export default SetupOpening;
