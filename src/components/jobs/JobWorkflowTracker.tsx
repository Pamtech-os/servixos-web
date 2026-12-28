'use client';

import { format } from 'date-fns';
import { Check, Circle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { useJobWorkflow } from '@/hooks/queries/use-jobs';
import { useMoney } from '@/hooks/use-money';
import { cn } from '@/lib/utils';
import type { JobWorkflowStage } from '@/lib/api-client';


import { useT } from '@/i18n/I18nProvider';
import { EN_MESSAGES } from '@/i18n/messages/en';
import type { TranslationKey } from '@/i18n/translate';

type Waiting = 'business' | 'client' | null;

type StepKey = keyof typeof EN_MESSAGES.workflow.steps;
const STEP_KEYS = EN_MESSAGES.workflow.steps;

const STAGE_WAITING: Record<JobWorkflowStage, Waiting> = {
  needs_contract: 'business',
  contract_draft: 'business',
  awaiting_signature: 'client',
  needs_invoice: 'business',
  awaiting_payment: 'client',
  ready_to_start: 'business',
  notify_start: 'business',
  in_progress: null,
  needs_close_out: 'business',
  awaiting_balance: 'client',
  completed: null,
  cancelled: null,
  price_required: 'business',
};

const WAITING_BADGE: Record<Exclude<Waiting, null>, { labelKey: TranslationKey; className: string }> = {
  business: {
    labelKey: 'workflow.yourMove',
    className: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  },
  client: {
    labelKey: 'workflow.waitingOnClient',
    className: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  },
};

/** Where one job is in the booking pipeline: its stage plus the ordered checklist. */
export default function JobWorkflowTracker({ jobId }: { jobId: string }) {
  const money = useMoney();
  const { data, isLoading, isError } = useJobWorkflow(jobId);
  const t = useT();

  if (isLoading) {
    return (
      <div className='space-y-2'>
        <Skeleton className='h-4 w-40' />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className='h-5 w-full' />
        ))}
      </div>
    );
  }

  if (isError || !data) return null;

  const known = data.stage in STAGE_WAITING;
  const stageLabel = known ? t(`workflow.stages.${data.stage}`) : data.stage;
  const waiting = known ? STAGE_WAITING[data.stage] : null;
  const badge = waiting ? WAITING_BADGE[waiting] : null;
  // The first unfinished step is the one the job is on now.
  const currentIndex = data.steps.findIndex((step) => !step.done);

  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <p className='text-sm font-medium'>{stageLabel}</p>
        {badge && (
          <span
            className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-medium', badge.className)}
          >
            {t(badge.labelKey)}
          </span>
        )}
      </div>

      <ol className='space-y-0'>
        {data.steps.map((step, i) => {
          const isCurrent = i === currentIndex && data.stage !== 'cancelled';
          const isLast = i === data.steps.length - 1;
          return (
            <li key={step.key} className='relative flex gap-3 pb-3 last:pb-0'>
              {!isLast && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute start-[9px] top-5 h-[calc(100%-1rem)] w-px',
                    step.done ? 'bg-emerald-500/50' : 'bg-border'
                  )}
                />
              )}
              <span
                className={cn(
                  'relative z-10 flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full border',
                  step.done
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : isCurrent
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground'
                )}
              >
                {step.done ? (
                  <Check size={11} strokeWidth={3} />
                ) : (
                  <Circle size={6} className={isCurrent ? 'fill-current' : ''} />
                )}
              </span>
              <div className='flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2'>
                <span
                  className={cn(
                    'text-sm',
                    step.done ? 'text-foreground' : isCurrent ? 'font-medium' : 'text-muted-foreground'
                  )}
                >
                  {step.key in STEP_KEYS ? t(`workflow.steps.${step.key as StepKey}`) : step.key}
                  <span className='sr-only'>
                    {step.done
                      ? t('workflow.done')
                      : isCurrent
                        ? t('workflow.current')
                        : t('workflow.notStarted')}
                  </span>
                </span>
                {step.at && (
                  <span className='text-[11px] text-muted-foreground'>
                    {format(new Date(step.at), 'PP, p')}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {data.depositRequired != null && data.depositRequired > 0 && (
        <p className='text-xs text-muted-foreground'>
          {t('workflow.deposit', {
            paid: money.format(data.paidTotal),
            required: money.format(data.depositRequired),
          })}
          {data.price != null && t('workflow.jobPrice', { price: money.format(data.price) })}
        </p>
      )}
    </div>
  );
}
