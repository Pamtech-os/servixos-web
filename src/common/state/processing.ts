/**
 * What the app-wide "processing" modal says while slow work runs. A mutation opts in with
 * `meta: { processing: '<kind>' }`; work that isn't a mutation (Stripe confirmation, a refetch
 * between two steps) goes through `trackProcessing`.
 */
export type ProcessingKind =
  | 'ai'
  | 'contract'
  | 'sending'
  | 'pdf'
  | 'deleting'
  | 'saving'
  | 'payment'
  | 'card'
  | 'plan'
  | 'redirecting'
  | 'exporting'
  | 'publishing'
  | 'importing'
  | 'uploading'
  | 'settingUp';

declare module '@tanstack/react-query' {
  interface Register {
    mutationMeta: { processing?: ProcessingKind };
  }
}

type Listener = () => void;

// Kinds in start order; the newest is the one on screen.
let tracked: readonly ProcessingKind[] = [];
const listeners = new Set<Listener>();

function setTracked(next: readonly ProcessingKind[]) {
  tracked = next;
  listeners.forEach((listener) => listener());
}

export const processingStore = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => tracked,
};

/** Shows the processing modal for as long as `work` runs, and passes its result through. */
export async function trackProcessing<T>(kind: ProcessingKind, work: Promise<T>): Promise<T> {
  setTracked([...tracked, kind]);
  try {
    return await work;
  } finally {
    const index = tracked.lastIndexOf(kind);
    setTracked(tracked.filter((_, i) => i !== index));
  }
}
