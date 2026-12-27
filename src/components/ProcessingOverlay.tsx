'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useMutationState } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useT } from '@/i18n/I18nProvider';
import { processingStore, type ProcessingKind } from '@/common/state/processing';

// Quick requests finish before this, so they don't flash a modal.
const SHOW_DELAY_MS = 300;

// Keys that could close the dialog underneath or press a control behind the modal.
const BLOCKED_KEYS = new Set(['Escape', 'Enter', ' ', 'Tab']);

const NO_KINDS: readonly ProcessingKind[] = [];

/** One modal for every slow operation, so the user always sees that something is happening. */
export default function ProcessingOverlay() {
  const t = useT();
  const pendingMutations = useMutationState({
    filters: { status: 'pending', predicate: (mutation) => !!mutation.options.meta?.processing },
    select: (mutation) => mutation.options.meta?.processing as ProcessingKind,
  });
  const tracked = useSyncExternalStore(
    processingStore.subscribe,
    processingStore.getSnapshot,
    () => NO_KINDS
  );
  // Tracked work wraps the step the user just took, so it wins over a mutation still running.
  const kind = tracked.at(-1) ?? pendingMutations.at(-1) ?? null;

  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!kind) {
      setVisible(false);
      return;
    }
    const timer = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [kind]);

  const shown = visible && kind;

  // Capture on window runs before Radix's document listeners.
  useEffect(() => {
    if (!shown) return;
    const block = (event: KeyboardEvent) => {
      if (!BLOCKED_KEYS.has(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', block, true);
    return () => window.removeEventListener('keydown', block, true);
  }, [shown]);

  if (!shown) return null;

  return (
    <div
      role='alertdialog'
      aria-modal='true'
      aria-busy='true'
      aria-labelledby='processing-title'
      aria-describedby='processing-body'
      // Radix dialogs set pointer-events: none on the body; stopping the event keeps a click
      // here from counting as "outside" an open dialog and closing it.
      onPointerDown={(event) => event.stopPropagation()}
      className='pointer-events-auto fixed inset-0 z-[200] flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm animate-in fade-in-0'
    >
      <div className='flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-border bg-card p-6 text-center shadow-2xl animate-in zoom-in-95'>
        <div className='flex h-12 w-12 items-center justify-center rounded-full bg-primary/10'>
          <Loader2 className='h-6 w-6 animate-spin text-primary' aria-hidden />
        </div>
        <div className='space-y-1.5' aria-live='polite'>
          <p id='processing-title' className='text-base font-semibold'>
            {t(`processing.${kind}.title`)}
          </p>
          <p id='processing-body' className='text-sm text-muted-foreground'>
            {t(`processing.${kind}.body`)}
          </p>
        </div>
      </div>
    </div>
  );
}
