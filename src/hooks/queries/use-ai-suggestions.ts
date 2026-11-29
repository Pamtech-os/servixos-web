'use client';

import { useQuery } from '@tanstack/react-query';
import { aiSuggestions } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const AI_SUGGESTIONS_KEY = 'ai-suggestions';

/**
 * Nested under the list key, so every invalidation of [AI_SUGGESTIONS_KEY, businessId] (sockets,
 * payments, jobs, contracts) also refreshes the Tracked outcomes, which change on the same events.
 */
export const trackedSuggestionsKey = (businessId: string) =>
  [AI_SUGGESTIONS_KEY, businessId, 'tracked'] as const;

// Outcomes can also settle with no event this tab hears (a scheduled check on the server).
const TRACKED_PENDING_POLL_MS = 60_000;

export function useAiSuggestions() {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [AI_SUGGESTIONS_KEY, businessId],
    queryFn: () => aiSuggestions.list(businessId),
    enabled: isReady,
  });
}

// Outcomes are evaluated server-side on each call, so refetch whenever the panel opens.
export function useTrackedSuggestions(isVisible: boolean) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: trackedSuggestionsKey(businessId),
    queryFn: () => aiSuggestions.tracked(businessId),
    enabled: isReady && isVisible,
    staleTime: 0,
    refetchInterval: (query) =>
      query.state.data?.tracked.some((t) => !t.outcomeStatus || t.outcomeStatus === 'pending')
        ? TRACKED_PENDING_POLL_MS
        : false,
  });
}
