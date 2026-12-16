'use client';

import { useT } from '@/i18n/I18nProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  streamOnboardingChat,
  type ChatAction,
  type ChatMessage,
  type ChatRequest,
  type OnboardingSession,
  type WebsitePreview,
} from '@/lib/api-client';
import { HttpError, getApiErrorMessage } from '@/common/network/http-client';
import { ONBOARDING_PREVIEW_KEY, ONBOARDING_SESSION_KEY } from '@/hooks/queries/use-onboarding';

export const MAX_CHAT_MESSAGE_LENGTH = 2000;

/** Reports a saved side-panel change to the assistant; `note` is the chat's interim wording. */
export type SendChatAction = (action: ChatAction, note: string) => void;

interface QueuedAction {
  action: ChatAction;
  /** Shown as the action note until the server's own wording is fetched. */
  note: string;
}

const actionKey = (action: ChatAction) =>
  'section' in action ? `${action.type}:${action.section}` : action.type;

/**
 * Sends workspace chat messages and side-panel actions, and applies the streamed events: text
 * grows the live assistant bubble, while section / starting_point / website events update the
 * cached session and preview so the profile panel and site preview re-render as the AI works.
 */
export function useOnboardingChat() {
  const t = useT();
  const queryClient = useQueryClient();
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  // Actions saved while a reply streams wait for its `done` (the server 409s a second stream).
  // Keyed per action+section so repeat saves of one section collapse into a single AI turn.
  const queueRef = useRef(new Map<string, QueuedAction>());

  useEffect(() => {
    const queue = queueRef.current;
    return () => {
      queue.clear();
      abortRef.current?.abort();
    };
  }, []);

  const updateSession = useCallback(
    (fn: (prev: OnboardingSession) => OnboardingSession) => {
      queryClient.setQueryData<OnboardingSession>([ONBOARDING_SESSION_KEY], (prev) =>
        prev ? fn(prev) : prev
      );
    },
    [queryClient]
  );

  const appendMessage = useCallback(
    (message: Omit<ChatMessage, 'createdAt'>) => {
      updateSession((prev) => ({
        ...prev,
        messages: [...prev.messages, { ...message, createdAt: new Date().toISOString() }],
      }));
    },
    [updateSession]
  );

  /** Streams one turn. Sets `abortRef` before its first await, so callers can rely on it as a lock. */
  const streamTurn = useCallback(
    async (request: ChatRequest, localTurn: Omit<ChatMessage, 'createdAt'>) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setError('');
      setIsStreaming(true);
      setStreamingText('');
      appendMessage(localTurn);

      // Accumulated outside React state so the final message isn't lost to batching.
      let reply = '';
      const flushReply = () => {
        if (reply.trim()) appendMessage({ role: 'assistant', content: reply });
        reply = '';
        setStreamingText('');
      };

      try {
        for await (const event of streamOnboardingChat(request, controller.signal)) {
          switch (event.type) {
            case 'text':
              reply += event.delta;
              setStreamingText(reply);
              break;
            case 'section':
              updateSession((prev) => ({
                ...prev,
                profile: { ...prev.profile, [event.section]: event.data },
              }));
              break;
            case 'starting_point':
              updateSession((prev) => ({ ...prev, startingPoint: event.startingPoint }));
              break;
            case 'website':
              queryClient.setQueryData<WebsitePreview>([ONBOARDING_PREVIEW_KEY], event.preview);
              break;
            case 'error':
              setError(t('onboarding.progressSaved', { message: event.message }));
              break;
            case 'done':
              break;
          }
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof HttpError && err.status === 409
              ? t('onboarding.replyInProgress')
              : getApiErrorMessage(err)
          );
        }
      } finally {
        flushReply();
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [appendMessage, updateSession, queryClient, t]
  );

  /** Sends queued actions one at a time, oldest first, until the queue is empty. */
  const drainQueue = useCallback(
    async (ranAction: boolean) => {
      const queue = queueRef.current;
      let refresh = ranAction;
      // Another drain may have started a turn already; it will pick up what is left.
      while (queue.size > 0 && !abortRef.current) {
        const [key, next] = queue.entries().next().value as [string, QueuedAction];
        queue.delete(key);
        refresh = true;
        await streamTurn({ action: next.action }, { role: 'user', kind: 'action', content: next.note });
      }
      // Swap the local action notes for the server's wording once the chat is idle.
      if (refresh && !abortRef.current) {
        void queryClient.invalidateQueries({ queryKey: [ONBOARDING_SESSION_KEY] });
      }
    },
    [streamTurn, queryClient]
  );

  const send = useCallback(
    async (rawMessage: string) => {
      const message = rawMessage.trim();
      if (!message || message.length > MAX_CHAT_MESSAGE_LENGTH || abortRef.current) return;
      await streamTurn({ message }, { role: 'user', kind: 'message', content: message });
      await drainQueue(false);
    },
    [streamTurn, drainQueue]
  );

  /**
   * Tells the assistant about a side-panel change. Call only after its save succeeded,
   * once per explicit save (each action costs an AI reply).
   */
  const sendAction = useCallback(
    async (action: ChatAction, note: string) => {
      queueRef.current.set(actionKey(action), { action, note });
      if (!abortRef.current) await drainQueue(true);
    },
    [drainQueue]
  );

  /** Closing the connection cancels the reply server-side. */
  const stop = useCallback(() => abortRef.current?.abort(), []);

  return {
    send,
    sendAction,
    stop,
    streamingText,
    isStreaming,
    error,
    clearError: () => setError(''),
  };
}
