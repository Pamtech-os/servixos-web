import { protectedGet, protectedRequest } from './core';
import type { ConceptRef, LearningMode } from './learning';

// ─── Types ────────────────────────────────────────────────────────────────────

export type AdvisorTopic = 'pricing' | 'marketing' | 'operations';

export interface AdvisorAnswer {
  inScope: boolean;
  topic: AdvisorTopic | null;
  title: string;
  answer: string;
  learningMode: LearningMode;
  /** Empty for out-of-scope answers. */
  concepts: ConceptRef[];
}

export interface AskAdvisorInput {
  question: string;
  topic?: AdvisorTopic;
}

/** One saved line of the advisor chat. */
export interface AdvisorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  title: string | null;
  topic: AdvisorTopic | null;
  concepts: ConceptRef[];
  createdAt: string | null;
}

export interface AdvisorHistoryPage {
  /** Oldest first. */
  messages: AdvisorMessage[];
  /** Older messages exist: load them with `before` set to the first id. */
  hasMore: boolean;
}

// ─── API ──────────────────────────────────────────────────────────────────────

// A first question waits on an AI call (the API gives it up to 30 s), so the
// default 15 s request timeout aborted it while the server finished and cached
// the answer, which is why the retry then worked instantly.
const ADVISOR_TIMEOUT_MS = 45_000;

export const aiAdvisor = {
  ask: (businessId: string, input: AskAdvisorInput): Promise<AdvisorAnswer> =>
    protectedRequest<AdvisorAnswer>('POST', '/ai/advisor', businessId, input, {
      timeoutMs: ADVISOR_TIMEOUT_MS,
    }),

  /** The caller's saved chat, latest page first; `before` loads older messages. */
  history: async (businessId: string, before?: string): Promise<AdvisorHistoryPage> => {
    const query = before ? `?before=${encodeURIComponent(before)}` : '';
    const envelope = await protectedGet<AdvisorHistoryPage>(
      `/ai/advisor/history${query}`,
      businessId
    );
    return envelope.data ?? { messages: [], hasMore: false };
  },

  /** "New chat": deletes the caller's saved chat. */
  clearHistory: (businessId: string): Promise<{ deleted: number }> =>
    protectedRequest<{ deleted: number }>('DELETE', '/ai/advisor/history', businessId),
};
