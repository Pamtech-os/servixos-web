import { useEffect, useState } from 'react';
import type { TranslationKey } from '@/i18n/translate';
import { useT } from '@/i18n/I18nProvider';
import {
  AlertCircle,
  Banknote,
  HeartHandshake,
  ListChecks,
  Loader2,
  Sparkles,
  Tag,
  type LucideIcon,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { Suggestion, SuggestionCategory } from '@/lib/api-client';

export const SUGGESTION_CATEGORY_LABELS: Record<SuggestionCategory, TranslationKey> = {
  cash_flow: 'suggestions.catCashFlow',
  pricing: 'suggestions.catPricing',
  customer_retention: 'suggestions.catRetention',
  job_workflow: 'suggestions.catNextStep',
};

const SUGGESTION_CATEGORY_ICONS: Record<SuggestionCategory, LucideIcon> = {
  cash_flow: Banknote,
  pricing: Tag,
  customer_retention: HeartHandshake,
  job_workflow: ListChecks,
};

export const GRADIENT_BUTTON_CLASS =
  'rounded-full bg-gradient-to-r from-blue-500 to-violet-500 text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60';

const CATEGORY_PILL_CLASS =
  'inline-flex items-center gap-1 rounded-full bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-medium text-violet-600 dark:text-violet-400';

export const SuggestionCategoryPill = ({
  category,
  className,
}: {
  category: SuggestionCategory | undefined;
  className?: string;
}) => {
  const t = useT();
  // Older cached cards or a category this build doesn't know yet fall back to a plain pill.
  const Icon = category ? SUGGESTION_CATEGORY_ICONS[category] : undefined;
  return (
    <span className={cn(CATEGORY_PILL_CLASS, className)}>
      {Icon && <Icon size={11} aria-hidden />}
      {t((category && SUGGESTION_CATEGORY_LABELS[category]) || 'suggestions.suggestion')}
    </span>
  );
};

interface ReviewSuggestionDialogProps {
  suggestion: Suggestion | null;
  isExecuting?: boolean;
  draftError?: string | null;
  onDraftChange?: () => void;
  onOpenChange: (open: boolean) => void;
  onExecute: (suggestion: Suggestion, draftValue: string | undefined) => void;
}

const ReviewSuggestionDialog = ({
  suggestion,
  isExecuting = false,
  draftError,
  onDraftChange,
  onOpenChange,
  onExecute,
}: ReviewSuggestionDialogProps) => {
  const t = useT();
  const [draftValue, setDraftValue] = useState('');

  useEffect(() => {
    setDraftValue(suggestion?.review.draft?.value ?? '');
  }, [suggestion]);

  const draft = suggestion?.review.draft;
  const isDraftEmpty = !!draft && draftValue.trim().length === 0;

  const handleDraftChange = (value: string) => {
    setDraftValue(value);
    onDraftChange?.();
  };

  return (
    <Dialog open={!!suggestion} onOpenChange={(open) => !isExecuting && onOpenChange(open)}>
      <DialogContent className='max-h-[90vh] max-w-lg overflow-y-auto sm:rounded-2xl'>
        {suggestion && (
          <>
            <DialogHeader className='space-y-2 text-start'>
              <SuggestionCategoryPill category={suggestion.category} className='w-fit' />
              <DialogTitle className='font-display text-lg leading-snug'>
                {suggestion.title}
              </DialogTitle>
              <DialogDescription className='leading-relaxed'>
                {suggestion.description}
              </DialogDescription>
            </DialogHeader>

            {suggestion.status === 'failed' && suggestion.failure && (
              <div className='flex gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive'>
                <AlertCircle size={16} className='mt-0.5 shrink-0' />
                <p>{suggestion.failure.message}</p>
              </div>
            )}

            <div className='rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm'>
              <div className='mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary'>
                <Sparkles size={13} />
                {t('suggestions.recommended')}
              </div>
              <p>{suggestion.recommendation}</p>
            </div>

            <div className='space-y-2'>
              <p className='text-xs font-semibold uppercase tracking-wide text-muted-foreground'>
                {suggestion.review.heading}
              </p>
              <dl className='divide-y divide-border rounded-xl border border-border'>
                {suggestion.review.details.map((detail) => (
                  <div
                    key={detail.label}
                    className='flex items-center justify-between gap-4 px-3 py-2 text-sm'
                  >
                    <dt className='text-muted-foreground'>{detail.label}</dt>
                    <dd className='text-end font-medium'>{detail.value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {draft && (
              <div className='space-y-2'>
                <Label htmlFor='suggestion-draft'>{draft.label}</Label>
                {draft.multiline ? (
                  <Textarea
                    id='suggestion-draft'
                    rows={6}
                    value={draftValue}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    aria-invalid={!!draftError}
                    disabled={isExecuting}
                  />
                ) : (
                  <Input
                    id='suggestion-draft'
                    value={draftValue}
                    onChange={(e) => handleDraftChange(e.target.value)}
                    aria-invalid={!!draftError}
                    disabled={isExecuting}
                  />
                )}
                {draftError ? (
                  <p className='text-[11px] text-destructive'>{draftError}</p>
                ) : (
                  <p className='text-[11px] text-muted-foreground'>
                    {t('suggestions.editBefore')}
                  </p>
                )}
              </div>
            )}

            <DialogFooter className='gap-2 sm:gap-0'>
              <Button
                variant='outline'
                className='rounded-full'
                onClick={() => onOpenChange(false)}
                disabled={isExecuting}
              >
                {t('suggestions.cancel')}
              </Button>
              <Button
                className={GRADIENT_BUTTON_CLASS}
                onClick={() => onExecute(suggestion, draft ? draftValue : undefined)}
                disabled={isExecuting || isDraftEmpty}
              >
                {isExecuting && <Loader2 size={14} className='me-1.5 animate-spin' />}
                {suggestion.status === 'failed' ? t('suggestions.retry') : suggestion.review.executeLabel}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ReviewSuggestionDialog;
