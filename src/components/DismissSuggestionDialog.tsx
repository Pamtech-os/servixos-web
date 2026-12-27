import { useEffect, useState } from 'react';
import type { TranslationKey } from '@/i18n/translate';
import { useT } from '@/i18n/I18nProvider';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { DismissReason, DismissSuggestionInput, Suggestion } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const MAX_NOTE_LENGTH = 500;

const REASONS: Array<{ value: DismissReason; label: TranslationKey }> = [
  { value: 'already_handled', label: 'suggestions.reasonHandled' },
  { value: 'not_now', label: 'suggestions.reasonLater' },
  { value: 'not_relevant', label: 'suggestions.reasonIrrelevant' },
  { value: 'incorrect', label: 'suggestions.reasonIncorrect' },
  { value: 'other', label: 'suggestions.reasonOther' },
];

// Only these reasons are read by a person, so only they ask for detail.
const NOTE_REASONS = new Set<DismissReason>(['incorrect', 'other']);

interface DismissSuggestionDialogProps {
  suggestion: Suggestion | null;
  isDismissing: boolean;
  onOpenChange: (open: boolean) => void;
  onDismiss: (suggestion: Suggestion, input: DismissSuggestionInput) => void;
}

const DismissSuggestionDialog = ({
  suggestion,
  isDismissing,
  onOpenChange,
  onDismiss,
}: DismissSuggestionDialogProps) => {
  const t = useT();
  const [reason, setReason] = useState<DismissReason | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setReason(null);
    setNote('');
  }, [suggestion]);

  const showNote = reason !== null && NOTE_REASONS.has(reason);

  const submit = () => {
    if (!suggestion) return;
    const trimmed = note.trim();
    onDismiss(suggestion, {
      ...(reason && { reason }),
      ...(showNote && trimmed && { note: trimmed }),
    });
  };

  return (
    <Dialog open={!!suggestion} onOpenChange={(open) => !isDismissing && onOpenChange(open)}>
      <DialogContent className='max-w-md sm:rounded-2xl'>
        <DialogHeader className='text-start'>
          <DialogTitle className='font-display text-lg'>{t('suggestions.dismissTitle')}</DialogTitle>
          <DialogDescription>
            {t('suggestions.dismissBody')}
          </DialogDescription>
        </DialogHeader>

        <div className='grid gap-2' role='radiogroup' aria-label={t('suggestions.reasonLabel')}>
          {REASONS.map((r) => (
            <button
              key={r.value}
              type='button'
              role='radio'
              aria-checked={reason === r.value}
              onClick={() => setReason((cur) => (cur === r.value ? null : r.value))}
              disabled={isDismissing}
              className={cn(
                'rounded-xl border px-3 py-2.5 text-start text-sm transition-colors',
                reason === r.value
                  ? 'border-primary bg-primary/10 font-medium'
                  : 'border-border hover:bg-muted'
              )}
            >
              {t(r.label)}
            </button>
          ))}
        </div>

        {showNote && (
          <div className='space-y-1'>
            <Textarea
              value={note}
              maxLength={MAX_NOTE_LENGTH}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                reason === 'incorrect'
                  ? t('suggestions.wrongPlaceholder')
                  : t('suggestions.notePlaceholder')
              }
              rows={3}
              disabled={isDismissing}
            />
            <p className='text-end text-[10px] text-muted-foreground'>
              {note.length}/{MAX_NOTE_LENGTH}
            </p>
          </div>
        )}

        <DialogFooter className='gap-2 sm:gap-0'>
          <Button variant='ghost' onClick={() => onOpenChange(false)} disabled={isDismissing}>
            {t('suggestions.cancel')}
          </Button>
          <Button onClick={submit} disabled={isDismissing}>
            {isDismissing && <Loader2 size={14} className='me-1.5 animate-spin' />}
            {t('suggestions.dismiss')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default DismissSuggestionDialog;
