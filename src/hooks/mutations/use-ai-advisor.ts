'use client';

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import {
  aiAdvisor,
  type AdvisorAnswer,
  type AdvisorHistoryPage,
  type AdvisorMessage,
  type AskAdvisorInput,
} from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export const ADVISOR_HISTORY_KEY = 'ai-advisor-history';

type HistoryData = InfiniteData<AdvisorHistoryPage, string | undefined>;

/** Keyed by user too: the chat is private to the person who had it. */
function useHistoryKey() {
  const { auth, businessId } = useBusinessAuth();
  return [ADVISOR_HISTORY_KEY, businessId, auth.user?.id ?? ''] as const;
}

/**
 * The saved advisor chat. The first page is the latest messages; each next page
 * is older, loaded only when asked for, so opening the advisor stays a small download.
 */
export function useAdvisorHistory() {
  const { businessId, isReady } = useBusinessAuth();
  const queryKey = useHistoryKey();

  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => aiAdvisor.history(businessId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => (page.hasMore ? page.messages[0]?.id : undefined),
    enabled: isReady && !!queryKey[2],
    // Only this tab adds to the chat, and it updates the cache itself.
    staleTime: Infinity,
  });
}

export function useAskAdvisor() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();
  const queryKey = useHistoryKey();

  return useMutation({
    mutationFn: (input: AskAdvisorInput) => aiAdvisor.ask(businessId, input),
    // The API saved the exchange; add it to the latest page instead of downloading the chat again.
    onSuccess: (answer: AdvisorAnswer, input) => {
      const now = new Date().toISOString();
      const added: AdvisorMessage[] = [
        {
          id: `local-${now}-q`,
          role: 'user',
          content: input.question.trim(),
          title: null,
          topic: answer.topic,
          concepts: [],
          createdAt: now,
        },
        {
          id: `local-${now}-a`,
          role: 'assistant',
          content: answer.answer,
          title: answer.title,
          topic: answer.topic,
          concepts: answer.concepts ?? [],
          createdAt: now,
        },
      ];
      queryClient.setQueryData<HistoryData>(queryKey, (prev) => {
        if (!prev || prev.pages.length === 0) {
          return { pages: [{ messages: added, hasMore: false }], pageParams: [undefined] };
        }
        const [latest, ...older] = prev.pages;
        return {
          ...prev,
          pages: [{ ...latest, messages: [...latest.messages, ...added] }, ...older],
        };
      });
    },
  });
}

/** "New chat": deletes the saved chat and empties the screen. */
export function useClearAdvisorHistory() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();
  const queryKey = useHistoryKey();

  return useMutation({
    mutationFn: () => aiAdvisor.clearHistory(businessId),
    onSuccess: () => {
      queryClient.setQueryData<HistoryData>(queryKey, {
        pages: [{ messages: [], hasMore: false }],
        pageParams: [undefined],
      });
    },
  });
}
