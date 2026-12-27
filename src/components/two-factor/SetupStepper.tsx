'use client';

import { useT } from '@/i18n/I18nProvider';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SetupStepperProps {
  steps: readonly string[];
  current: number;
}

const SetupStepper = ({ steps, current }: SetupStepperProps) => {
  const t = useT();
  return (
    <ol className='flex items-center' aria-label={t('twoFactor.setupProgress')}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li
            key={label}
            className={cn('flex items-center', i < steps.length - 1 && 'flex-1')}
            aria-current={active ? 'step' : undefined}
          >
            <div className='flex flex-col items-center gap-1'>
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold transition-colors',
                  done && 'border-primary bg-primary text-primary-foreground',
                  active && 'border-primary bg-primary/10 text-primary',
                  !done && !active && 'border-border text-muted-foreground'
                )}
              >
                {done ? <Check size={14} /> : i + 1}
              </span>
              <span
                className={cn(
                  'hidden text-[11px] font-medium sm:block',
                  active ? 'text-foreground' : 'text-muted-foreground'
                )}
              >
                {label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <span
                className={cn(
                  'mx-1 mb-0 h-px flex-1 sm:mb-5',
                  done ? 'bg-primary' : 'bg-border'
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
};

export default SetupStepper;
