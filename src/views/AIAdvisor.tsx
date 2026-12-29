'use client';

import { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send,
  Bot,
  User,
  Megaphone,
  Settings2,
  Sparkles,
  Loader2,
  GraduationCap,
  History,
  SquarePen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { toast } from '@/components/ui/sonner';
import {
  getApiErrorMessage,
  getSubscriptionRequiredInfo,
  isAiCreditsExhausted,
} from '@/common/network/http-client';
import {
  useAdvisorHistory,
  useAskAdvisor,
  useClearAdvisorHistory,
} from '@/hooks/mutations/use-ai-advisor';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useUpgradePlan } from '@/common/state/upgrade-plan-context';
import { useUiActions } from '@/common/state/ui-context';
import LearningModeSwitch from '@/components/learning/LearningModeSwitch';
import type { AdvisorTopic, ConceptRef } from '@/lib/api-client';
import { CurrencyIcon, type IconComponent } from '@/components/CurrencyIcon';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  title?: string | null;
  content: string;
  concepts?: ConceptRef[];
}

const quickTopics: {
  label: TranslationKey;
  topic: AdvisorTopic;
  icon: IconComponent;
  prompt: TranslationKey;
  iconGradient: string;
  bg: string;
  textColor: string;
}[] = [
  {
    label: 'advisor.topicPricing',
    topic: 'pricing',
    icon: CurrencyIcon,
    prompt: 'advisor.promptPricing',
    iconGradient: 'linear-gradient(135deg, rgb(16 185 129), rgb(5 150 105))',
    bg: 'bg-emerald-500/10',
    textColor: 'text-emerald-600',
  },
  {
    label: 'advisor.topicMarketing',
    topic: 'marketing',
    icon: Megaphone,
    prompt: 'advisor.promptMarketing',
    iconGradient: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--secondary)))',
    bg: 'bg-primary/10',
    textColor: 'text-primary',
  },
  {
    label: 'advisor.topicOperations',
    topic: 'operations',
    icon: Settings2,
    prompt: 'advisor.promptOperations',
    iconGradient: 'linear-gradient(135deg, rgb(139 92 246), rgb(124 58 237))',
    bg: 'bg-violet-500/10',
    textColor: 'text-violet-600',
  },
];

function capitalize(value: string) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

const AIAdvisor = () => {
  const t = useT();
  const [input, setInput] = useState('');
  // The question on screen while its answer is on the way; saved with the answer by the API.
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [confirmNewChat, setConfirmNewChat] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Distance from the bottom before older messages load, so the view stays where it was.
  const keepOffsetRef = useRef<number | null>(null);
  const router = useRouter();
  const history = useAdvisorHistory();
  const { mutateAsync: askAdvisor, isPending } = useAskAdvisor();
  const clearHistory = useClearAdvisorHistory();
  const { showUpgradeModal } = useUpgradePlan();
  const { openLearn } = useUiActions();

  // Pages arrive newest first, each oldest first inside: reverse the pages to read in order.
  const messages = useMemo<Message[]>(() => {
    const saved = [...(history.data?.pages ?? [])].reverse().flatMap((page) => page.messages);
    return pendingQuestion
      ? [...saved, { id: 'pending-question', role: 'user', content: pendingQuestion }]
      : saved;
  }, [history.data, pendingQuestion]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (keepOffsetRef.current !== null) {
      el.scrollTop = el.scrollHeight - keepOffsetRef.current;
      keepOffsetRef.current = null;
      return;
    }
    el.scrollTop = el.scrollHeight;
  }, [messages, isPending]);

  const loadOlder = () => {
    const el = scrollRef.current;
    if (el) keepOffsetRef.current = el.scrollHeight - el.scrollTop;
    void history.fetchNextPage();
  };

  const handleNewChat = async () => {
    try {
      await clearHistory.mutateAsync();
      setConfirmNewChat(false);
    } catch (err) {
      toast.error(t('advisor.newChatFailed'), { description: getApiErrorMessage(err) });
    }
  };

  const handleSend = async (question: string, topic?: AdvisorTopic) => {
    const trimmed = question.trim();
    if (!trimmed || isPending) return;

    setPendingQuestion(trimmed);
    setInput('');

    try {
      await askAdvisor({ question: trimmed, topic });
    } catch (err) {
      // Nothing was saved: give the question back so it can be sent again.
      setInput(trimmed);
      if (isAiCreditsExhausted(err)) {
        // The app-wide dialog explains it.
        return;
      }
      const subscriptionInfo = getSubscriptionRequiredInfo(err);
      if (subscriptionInfo) {
        const upgradeUrl = subscriptionInfo.upgradeUrl || '/settings?tab=subscription';
        showUpgradeModal({
          featureName: t('advisor.featureName'),
          currentPlan: capitalize(subscriptionInfo.currentPlan) || undefined,
          requiredPlan: capitalize(subscriptionInfo.requiredPlan) || 'Growth',
          onUpgrade: () => router.push(upgradeUrl),
        });
        return;
      }
      toast.error(t('advisor.failed'), { description: getApiErrorMessage(err) });
    } finally {
      setPendingQuestion(null);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend(input);
    }
  };

  const isLoadingHistory = history.isLoading;
  const showWelcome = messages.length === 0 && !isPending && !isLoadingHistory;

  return (
    <div className='flex h-full min-h-0 flex-col overflow-hidden'>
      {/* Header */}
      <div className='mb-2 flex shrink-0 flex-col gap-2 sm:mb-3 sm:flex-row sm:items-start sm:justify-between'>
        <div>
          <h1 className='font-display flex items-center gap-2 text-xl font-bold md:text-2xl'>
            <Bot size={24} className='text-primary' />
            {t('advisor.title')}
          </h1>
          <p className='text-xs text-muted-foreground'>
            {t('advisor.subtitle')}
          </p>
        </div>
        <div className='flex shrink-0 items-center gap-2'>
          {messages.length > 0 && (
            <Button
              variant='outline'
              size='sm'
              className='gap-1.5'
              onClick={() => setConfirmNewChat(true)}
              disabled={isPending || clearHistory.isPending}
            >
              <SquarePen size={14} />
              {t('advisor.newChat')}
            </Button>
          )}
          <LearningModeSwitch className='shrink-0' />
        </div>
      </div>

      {/* Chat area */}
      <Card className='flex min-h-0 flex-1 flex-col overflow-hidden border-border'>
        <div ref={scrollRef} className='min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 md:p-6'>
          {isLoadingHistory && (
            <div className='flex h-full items-center justify-center'>
              <Loader2 className='h-5 w-5 animate-spin text-muted-foreground' />
            </div>
          )}

          {history.hasNextPage && (
            <div className='mb-4 flex justify-center'>
              <Button
                variant='ghost'
                size='sm'
                className='gap-1.5 text-xs text-muted-foreground'
                onClick={loadOlder}
                disabled={history.isFetchingNextPage}
              >
                {history.isFetchingNextPage ? (
                  <Loader2 size={12} className='animate-spin' />
                ) : (
                  <History size={12} />
                )}
                {t('advisor.loadEarlier')}
              </Button>
            </div>
          )}

          {showWelcome && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className='flex h-full flex-col items-center justify-center text-center'
            >
              <div className='gradient-bg mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-primary-foreground shadow-lg sm:mb-6 sm:h-16 sm:w-16'>
                <Sparkles size={32} />
              </div>
              <h2 className='mb-2 font-display text-lg font-bold sm:text-xl'>
                {t('advisor.welcome')}
              </h2>
              <p className='mb-6 max-w-md text-xs text-muted-foreground sm:mb-8 sm:text-sm'>
                {t('advisor.welcomeBody')}
              </p>
              <div className='grid w-full max-w-lg gap-2 sm:grid-cols-3 sm:gap-3'>
                {quickTopics.map((topic) => (
                  <motion.button
                    key={topic.label}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => void handleSend(t(topic.prompt), topic.topic)}
                    className={`flex items-center justify-start gap-3 rounded-xl border border-border p-3 text-start transition-all hover:shadow-md sm:flex-col sm:items-center sm:p-5 sm:text-center ${topic.bg}`}
                  >
                    <div
                      className='flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-primary-foreground shadow-sm sm:h-11 sm:w-11'
                      style={{ background: topic.iconGradient }}
                    >
                      <topic.icon size={20} />
                    </div>
                    <span className={`text-sm font-semibold ${topic.textColor}`}>
                      {t(topic.label)}
                    </span>
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}

          {/* Messages */}
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={isLoadingHistory ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', damping: 20 }}
                className={`mb-4 flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`flex max-w-[92%] gap-3 sm:max-w-[80%] ${
                    msg.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      msg.role === 'user'
                        ? 'gradient-bg text-primary-foreground'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {msg.role === 'user' ? <User size={16} /> : <Bot size={16} />}
                  </div>
                  <div
                    className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-br from-primary to-primary/90 text-primary-foreground rounded-ee-md'
                        : 'bg-muted text-foreground rounded-es-md'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <div className='prose prose-sm dark:prose-invert max-w-none'>
                        {msg.title && (
                          <h3 className='mt-0 mb-2 text-base font-bold'>{msg.title}</h3>
                        )}
                        {msg.content.split('\n').map((line, i) =>
                          line.trim() === '' ? (
                            <br key={i} />
                          ) : (
                            <p key={i} className='my-0.5 whitespace-pre-wrap'>
                              {line}
                            </p>
                          )
                        )}
                      </div>
                    ) : (
                      msg.content
                    )}
                    {msg.role === 'assistant' && msg.concepts && msg.concepts.length > 0 && (
                      <div className='mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2'>
                        <span className='text-[11px] text-muted-foreground'>{t('advisor.learnAbout')}</span>
                        {msg.concepts.map((concept) => (
                          <button
                            key={concept.key}
                            type='button'
                            onClick={() => openLearn({ concept: concept.key })}
                            className='inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-0.5 text-[11px] font-medium text-blue-600 transition-colors hover:bg-blue-500/10 dark:text-blue-400'
                          >
                            <GraduationCap size={11} aria-hidden />
                            {concept.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {isPending && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className='mb-4 flex items-center gap-3'
            >
              <div className='flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground'>
                <Bot size={16} />
              </div>
              <div className='flex items-center gap-2 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground'>
                <Loader2 size={14} className='animate-spin' />
                {t('advisor.analyzing')}
              </div>
            </motion.div>
          )}
        </div>

        {/* Input */}
        <div className='border-t border-border p-3 sm:p-4'>
          {messages.length > 0 && (
            <div className='mb-3 flex flex-wrap gap-2'>
              {quickTopics.map((topic) => (
                <Button
                  key={topic.label}
                  variant='outline'
                  size='sm'
                  className='gap-1.5 text-xs'
                  onClick={() => void handleSend(t(topic.prompt), topic.topic)}
                  disabled={isPending}
                >
                  <topic.icon size={12} />
                  {t(topic.label)}
                </Button>
              ))}
            </div>
          )}
          <div className='flex items-center gap-2'>
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t('advisor.placeholder')}
              className='flex-1'
              maxLength={500}
              disabled={isPending}
            />
            <motion.div whileTap={{ scale: 0.9 }}>
              <Button
                size='icon'
                onClick={() => void handleSend(input)}
                disabled={!input.trim() || isPending}
                className='gradient-bg h-10 w-10 rounded-full text-primary-foreground shadow-md'
              >
                <Send size={16} />
              </Button>
            </motion.div>
          </div>
        </div>
      </Card>

      <AlertDialog
        open={confirmNewChat}
        onOpenChange={(open) => {
          if (!open && !clearHistory.isPending) setConfirmNewChat(false);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('advisor.newChatTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('advisor.newChatBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={clearHistory.isPending}>
              {t('advisor.keepChat')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={clearHistory.isPending}
              onClick={(e) => {
                // Stays open until the chat is deleted; handleNewChat closes it.
                e.preventDefault();
                void handleNewChat();
              }}
            >
              {clearHistory.isPending && <Loader2 className='animate-spin' />}
              {t('advisor.newChatConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AIAdvisor;
