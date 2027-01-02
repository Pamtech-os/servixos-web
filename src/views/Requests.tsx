'use client';

import { useSearchParams } from 'next/navigation';
import { useT } from '@/i18n/I18nProvider';
import { EN_MESSAGES } from '@/i18n/messages/en';
import { useStatusLabel } from '@/i18n/status';
import type { TranslationKey } from '@/i18n/translate';
import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Inbox,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  Search,
  MessageCircle,
  Sparkles,
  Banknote,
  Loader2,
  Ban,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PriceInput } from '@/components/ui/price-input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { DatePicker } from '@/components/ui/date-picker';
import PaginationControls from '@/components/ui/pagination-controls';
import { format, isValid } from 'date-fns';
import { toast } from '@/components/ui/sonner';
import ConfirmModal from '@/components/ConfirmModal';
import ChatUI from '@/components/ChatUI';
import {
  getApiErrorMessage,
  getSubscriptionRequiredInfo,
  isPlanLimitReached,
} from '@/common/network/http-client';
import { useAccess } from '@/hooks/permissions/use-access';
import { useFeatureUpgrade } from '@/hooks/use-feature-upgrade';
import { usePlanLimitGuard } from '@/components/plan-limits/plan-limit-store';
import { PlanUsageHint } from '@/components/plan-limits/PlanUsage';
import {
  useServiceRequests,
  useServiceRequest,
  useRequestPriceEstimate,
  useRequestConversation,
} from '@/hooks/queries/use-requests';
import { useUpdateRequest, useDeleteRequest } from '@/hooks/mutations/use-requests';
import EmailStatusBadge from '@/components/requests/EmailStatusBadge';
import RequestEmailPanel from '@/components/requests/RequestEmailPanel';
import { useCooldowns } from '@/hooks/use-cooldowns';
import { useClientChatSocket } from '@/hooks/use-client-chat-socket';
import { buildPaginationMeta } from '@/lib/pagination';
import { formatMoney } from '@/lib/money';
import { OPEN_REQUEST_EVENT } from '@/lib/open-request';
import type { ServiceRequest, RequestStatus } from '@/lib/api-client';

const ITEMS_PER_PAGE = 10;
// Resend confirmation and fix booking email share a one-minute server cooldown per request.
const EMAIL_COOLDOWN_MS = 60_000;

const safeFormat = (value: string | undefined | null, fmt: string, fallback = '—') => {
  if (!value) return fallback;
  const d = new Date(value);
  return isValid(d) ? format(d, fmt) : fallback;
};

const statusStyles: Record<RequestStatus, string> = {
  pending: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  accepted: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  rejected: 'bg-destructive/10 text-destructive border-destructive/20',
  cancelled: 'bg-muted text-muted-foreground border-border',
};

const canShowRequestChat = (status: RequestStatus) =>
  status !== 'accepted' && status !== 'rejected';

type Priority = keyof typeof EN_MESSAGES.priority;
const PRIORITY_KEYS = EN_MESSAGES.priority;

const STATUS_TABS: Array<{ labelKey: TranslationKey; value: RequestStatus | undefined }> = [
  { labelKey: 'requests.all', value: undefined },
  { labelKey: 'status.pending', value: 'pending' },
  { labelKey: 'status.accepted', value: 'accepted' },
  { labelKey: 'status.rejected', value: 'rejected' },
  { labelKey: 'status.cancelled', value: 'cancelled' },
];

// ─── Conversation chat wrapper ────────────────────────────────────────────────

function RequestChatSheet({
  request,
  open,
  onClose,
}: {
  request: ServiceRequest | null;
  open: boolean;
  onClose: () => void;
}) {
  const requestId = request?._id ?? '';
  const t = useT();
  const statusLabel = useStatusLabel();
  const requestClientName = request?.clientName ?? t('requests.client');

  // Loaded once when the chat opens; new messages arrive over the live connection.
  const conversationQuery = useRequestConversation(requestId, open && !!request);
  const conversation = conversationQuery.data;
  const clientId = conversation?.clientId ?? '';

  const {
    chatMessages,
    isClientOnline,
    typingLabel,
    sendMessage,
    emitTypingStart,
    emitTypingStop,
    attachmentLink,
  } = useClientChatSocket({
      clientId,
      peerName: requestClientName,
      enabled: open && !!clientId,
      conversationId: conversation?._id,
      externalHistory: conversation?.messages,
    });

  const isLoadingConversation =
    conversationQuery.isLoading || (conversationQuery.isFetching && !conversationQuery.data);
  const hasBlockingConversationError = !!conversationQuery.error && !conversationQuery.data;

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className='w-full sm:max-w-md p-0 flex flex-col'>
        <SheetHeader className='p-4 pb-0'>
          <SheetTitle className='text-base'>
            {t('requests.chatWith', { name: request?.clientName ?? '' })}
          </SheetTitle>
          {request && (
            <p className='text-xs text-muted-foreground'>
              {request.service} &bull; {statusLabel(request.status)}
            </p>
          )}
        </SheetHeader>
        <div className='flex-1 min-h-0 p-4 pt-2'>
          {isLoadingConversation ? (
            <div className='flex h-full items-center justify-center'>
              <div className='flex flex-col items-center gap-2 text-center'>
                <Loader2 className='h-5 w-5 animate-spin text-muted-foreground' />
                <p className='text-xs text-muted-foreground'>{t('requests.loadingConversation')}</p>
              </div>
            </div>
          ) : hasBlockingConversationError ? (
            <div className='flex h-full items-center justify-center px-4'>
              <div className='max-w-[280px] text-center space-y-3'>
                <p className='text-sm font-medium'>{t('requests.conversationFailed')}</p>
                <p className='text-xs text-muted-foreground'>
                  {getApiErrorMessage(conversationQuery.error)}
                </p>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    void conversationQuery.refetch();
                  }}
                >
                  {t('requests.retry')}
                </Button>
              </div>
            </div>
          ) : (
            <ChatUI
              messages={chatMessages}
              onSendMessage={sendMessage}
              clientName={request?.clientName ?? ''}
              isClientOnline={isClientOnline}
              onTypingStart={emitTypingStart}
              onTypingStop={emitTypingStop}
              typingIndicatorText={typingLabel}
              resolveAttachmentUrl={attachmentLink}
              className='h-full'
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── AI Price Estimate button ─────────────────────────────────────────────────

function AiPriceButton({
  requestId,
  hasEstimate,
  onEstimate,
}: {
  requestId: string;
  hasEstimate: boolean;
  onEstimate: (price: number) => void;
}) {
  const { refetch, isFetching } = useRequestPriceEstimate(requestId);
  const t = useT();
  const showFeatureUpgrade = useFeatureUpgrade();

  const handleClick = async () => {
    const result = await refetch();
    const required = getSubscriptionRequiredInfo(result.error);
    if (required) {
      showFeatureUpgrade('ai.pricing-assistant', required);
      return;
    }
    if (result.data) {
      onEstimate(result.data.suggestedPrice);
      const { confidence } = result.data;
      toast.success(t('requests.aiSuggested'), {
        description: t('requests.aiSuggestedDescription', {
          price: formatMoney(result.data.suggestedPrice, result.data.currency),
          confidence: confidence in PRIORITY_KEYS ? t(`priority.${confidence as Priority}`) : confidence,
        }),
      });
    }
  };

  return (
    <Button
      size='sm'
      variant='outline'
      className='gap-1.5 h-7 text-xs'
      onClick={handleClick}
      disabled={isFetching || hasEstimate}
    >
      {isFetching ? (
        <Loader2 className='h-3 w-3 animate-spin' />
      ) : (
        <Sparkles size={12} />
      )}
      {isFetching
        ? t('requests.analyzing')
        : hasEstimate
          ? t('requests.priceSuggested')
          : t('requests.aiSuggestPrice')}
    </Button>
  );
}

// ─── Main view ────────────────────────────────────────────────────────────────

const Requests = () => {
  const t = useT();
  // Pricing help is a Growth feature: Starter doesn't see the AI price button at all.
  const { canUsePricingAssistant } = useAccess();
  const statusLabel = useStatusLabel();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<RequestStatus | undefined>(undefined);
  const [page, setPage] = useState(1);

  const [selectedRequest, setSelectedRequest] = useState<ServiceRequest | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatRequest, setChatRequest] = useState<ServiceRequest | null>(null);

  const [confirmAction, setConfirmAction] = useState<{
    type: 'accept' | 'reject' | 'cancel' | 'delete';
    request: ServiceRequest;
  } | null>(null);

  const [adjustedDate, setAdjustedDate] = useState<Date | undefined>();
  const [adjustedEndDate, setAdjustedEndDate] = useState<Date | undefined>();
  const [pricingValue, setPricingValue] = useState(0);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const minEndDate = useMemo(
    () => (adjustedDate && adjustedDate > today ? adjustedDate : today),
    [adjustedDate, today]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading } = useServiceRequests({
    search: debouncedSearch || undefined,
    status: statusFilter,
    page,
    limit: ITEMS_PER_PAGE,
  });

  const requests = data?.data ?? [];
  const statistics = data?.statistics;
  const meta = data?.meta ?? buildPaginationMeta({ page, limit: ITEMS_PER_PAGE, total: 0 });

  const updateRequest = useUpdateRequest();
  // Accepting a booking creates a job, so it counts against the monthly job cap.
  const planLimitReached = usePlanLimitGuard();
  const deleteRequest = useDeleteRequest();
  const emailCooldowns = useCooldowns(EMAIL_COOLDOWN_MS);

  // The open request's live copy, so email changes and refetches show without reopening.
  const liveDetailQuery = useServiceRequest(detailOpen ? selectedRequest?._id ?? '' : '');
  const detailRequest = liveDetailQuery.data ?? selectedRequest;

  // The owner's setup price for the service pre-fills an empty quote, once per opened request.
  const prefilledFor = useRef('');
  const listedPrice = liveDetailQuery.data?.listedPrice ?? null;
  useEffect(() => {
    const live = liveDetailQuery.data;
    if (!live || prefilledFor.current === live._id) return;
    prefilledFor.current = live._id;
    // The list copy may predate the acceptance: take the saved dates from the live copy.
    if (live.status !== 'pending' && live.startDate) {
      setAdjustedDate(new Date(live.startDate));
      setAdjustedEndDate(live.endDate ? new Date(live.endDate) : undefined);
    }
    if (live.status === 'pending' && !live.quotedPrice && live.listedPrice) {
      setPricingValue((current) => current || live.listedPrice || 0);
    }
  }, [liveDetailQuery.data]);

  // Deep link /requests?id=<id> (from the priorities card) opens that request once. Read from the
  // router: on a client navigation window.location still holds the previous page's URL.
  const linkedIdParam = useSearchParams().get('id') ?? '';
  const [linkedId, setLinkedId] = useState(linkedIdParam);
  const { data: linkedRequest, isError: linkedError } = useServiceRequest(linkedId);

  const openDetail = (req: ServiceRequest) => {
    // An actioned request shows the dates saved on acceptance; a pending one starts from
    // what the client asked for, never in the past.
    const saved = req.status !== 'pending' && Boolean(req.startDate);
    const rawDate = new Date((saved ? req.startDate : req.requestedDate) ?? req.requestedDate);
    const reqDate = isValid(rawDate) ? rawDate : today;
    reqDate.setHours(0, 0, 0, 0);
    const startDate = !saved && reqDate < today ? today : reqDate;

    const endSource = saved ? req.endDate : req.requestedEndDate;
    const rawEnd = endSource ? new Date(endSource) : undefined;
    const reqEndDate = rawEnd && isValid(rawEnd) ? rawEnd : undefined;
    if (reqEndDate) reqEndDate.setHours(0, 0, 0, 0);
    const endDate = reqEndDate ? (reqEndDate < startDate ? startDate : reqEndDate) : undefined;

    setSelectedRequest(req);
    setAdjustedDate(startDate);
    setAdjustedEndDate(endDate);
    setPricingValue(req.quotedPrice ?? 0);
    prefilledFor.current = '';
    setDetailOpen(true);
  };

  useEffect(() => {
    const onOpen = (e: Event) => setLinkedId((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_REQUEST_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_REQUEST_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!linkedId || (!linkedRequest && !linkedError)) return;
    if (linkedRequest) openDetail(linkedRequest);
    else toast.error(t('requests.notFound'));
    setLinkedId('');
    window.history.replaceState(null, '', window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedId, linkedRequest, linkedError]);

  const handleStartDateSelect = (date: Date | undefined) => {
    setAdjustedDate(date);
    if (date && adjustedEndDate && adjustedEndDate < date) {
      setAdjustedEndDate(date);
    }
  };

  const handleConfirmAction = () => {
    if (!confirmAction) return;
    const { type, request } = confirmAction;

    if (type === 'delete') {
      deleteRequest.mutate(request._id, {
        onSuccess: () => {
          toast.success(t('requests.deleted'));
          setConfirmAction(null);
          if (detailOpen && selectedRequest?._id === request._id) setDetailOpen(false);
        },
        onError: (err) => {
          toast.error(t('requests.deleteFailed'), { description: getApiErrorMessage(err) });
          setConfirmAction(null);
        },
      });
      return;
    }

    if (type === 'accept') {
      if (!pricingValue || pricingValue <= 0) {
        toast.error(t('requests.pricingRequired'), {
          description: t('requests.pricingRequiredDescription'),
        });
        setConfirmAction(null);
        return;
      }
    }

    const statusMap = { accept: 'accepted', reject: 'rejected', cancel: 'cancelled' } as const;
    const input =
      type === 'accept'
        ? {
            status: 'accepted' as const,
            quotedPrice: pricingValue,
            startDate: adjustedDate?.toISOString(),
            endDate: adjustedEndDate?.toISOString(),
          }
        : { status: statusMap[type] };

    updateRequest.mutate(
      { id: request._id, input },
      {
        onSuccess: () => {
          toast.success(t(`requests.${statusMap[type]}`));
          if (
            (type === 'accept' || type === 'reject') &&
            chatRequest?._id === request._id &&
            chatOpen
          ) {
            setChatOpen(false);
          }
          setConfirmAction(null);
          setDetailOpen(false);
        },
        onError: (err) => {
          setConfirmAction(null);
          if (isPlanLimitReached(err)) return;
          toast.error(t('requests.updateFailed'), { description: getApiErrorMessage(err) });
        },
      }
    );
  };

  const summaryCards = [
    {
      title: t('requests.total'),
      value: statistics?.total ?? 0,
      icon: Inbox,
      gradient: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--secondary)))',
    },
    {
      title: t('status.pending'),
      value: statistics?.pending ?? 0,
      icon: Clock,
      gradient: 'linear-gradient(135deg, rgb(245 158 11), rgb(251 191 36))',
    },
    {
      title: t('status.accepted'),
      value: statistics?.accepted ?? 0,
      icon: CheckCircle2,
      gradient: 'linear-gradient(135deg, rgb(16 185 129), rgb(52 211 153))',
    },
    {
      title: t('status.rejected'),
      value: statistics?.rejected ?? 0,
      icon: XCircle,
      gradient: 'linear-gradient(135deg, hsl(var(--destructive)), hsl(var(--destructive) / 0.7))',
    },
  ];

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='font-display text-2xl font-bold md:text-3xl'>{t('requests.title')}</h1>
        <p className='text-sm text-muted-foreground'>{t('requests.subtitle')}</p>
      </div>

      {/* Summary cards */}
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
        {summaryCards.map((stat, i) => (
          <motion.div
            key={stat.title}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08 }}
          >
            <Card>
              <CardContent className='relative p-6'>
                {isLoading ? (
                  <>
                    <Skeleton className='mb-2 h-4 w-24' />
                    <Skeleton className='h-8 w-16' />
                  </>
                ) : (
                  <>
                    <div
                      className='absolute end-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl text-primary-foreground shadow-sm'
                      style={{ background: stat.gradient }}
                    >
                      <stat.icon size={20} />
                    </div>
                    <p className='text-sm font-medium text-muted-foreground'>{stat.title}</p>
                    <p className='mt-1 font-display text-2xl font-bold'>{stat.value}</p>
                  </>
                )}
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Request list */}
      <Card>
        <CardHeader className='flex flex-col gap-3'>
          <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
            <CardTitle className='text-base'>{t('requests.allRequests')}</CardTitle>
            <div className='relative w-full sm:w-64'>
              <Search className='absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
              <Input
                placeholder={t('requests.search')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className='ps-9'
              />
            </div>
          </div>

          {/* Status tabs */}
          <div className='flex flex-wrap gap-1.5'>
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.labelKey}
                onClick={() => {
                  setStatusFilter(tab.value);
                  setPage(1);
                }}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  statusFilter === tab.value
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-transparent text-muted-foreground hover:border-primary/50 hover:text-foreground'
                }`}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className='space-y-3'>
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className='h-16 w-full rounded-lg' />
              ))}
            </div>
          ) : (
            <>
              <div className='space-y-3'>
                <AnimatePresence>
                  {requests.map((req, i) => (
                    <motion.div
                      key={req._id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ delay: i * 0.04 }}
                      className='flex flex-col gap-3 rounded-lg border border-border p-4 transition-colors hover:bg-muted/30 lg:flex-row lg:items-center lg:justify-between'
                    >
                      <div className='flex-1 min-w-0'>
                        <div className='flex items-center gap-2 flex-wrap'>
                          <span className='font-medium text-sm'>{req.clientName}</span>
                          <Badge
                            variant='outline'
                            className={`text-xs ${statusStyles[req.status]}`}
                          >
                            {statusLabel(req.status)}
                          </Badge>
                          <EmailStatusBadge status={req.emailStatus} />
                        </div>
                        <p className='text-sm text-muted-foreground mt-0.5'>{req.service}</p>
                        <p className='text-xs text-muted-foreground mt-0.5'>
                          {safeFormat(req.createdAt, 'MMM d, yyyy')}
                        </p>
                      </div>

                      <div className='flex w-full flex-wrap items-center gap-2 lg:w-auto lg:justify-end'>
                        <Button
                          variant='outline'
                          size='sm'
                          className='flex-1 gap-1.5 lg:flex-none'
                          onClick={() => openDetail(req)}
                        >
                          <Eye size={14} /> {t('requests.view')}
                        </Button>
                        {canShowRequestChat(req.status) && (
                          <Button
                            variant='outline'
                            size='sm'
                            className='flex-1 gap-1.5 lg:flex-none'
                            onClick={() => {
                              setChatRequest(req);
                              setChatOpen(true);
                            }}
                          >
                            <MessageCircle size={14} /> {t('requests.chat')}
                          </Button>
                        )}
                        {req.status === 'pending' && (
                          <Button
                            variant='destructive'
                            size='sm'
                            className='flex-1 gap-1.5 lg:flex-none'
                            onClick={() => setConfirmAction({ type: 'reject', request: req })}
                          >
                            <Ban size={14} /> {t('requests.reject')}
                          </Button>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>

                {requests.length === 0 && (
                  <p className='py-8 text-center text-sm text-muted-foreground'>
                    {t('requests.none')}
                  </p>
                )}
              </div>

              <PaginationControls
                meta={meta}
                onPageChange={setPage}
                className='mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'
                labelClassName='text-sm text-muted-foreground'
                controlsClassName='flex gap-2 self-end sm:self-auto'
                buttonSize='sm'
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Detail dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className='max-h-[90vh] overflow-y-auto backdrop-blur-xl sm:max-w-lg'>
          <DialogHeader className='flex-row flex-wrap items-center gap-2 space-y-0 pe-6'>
            <DialogTitle>{t('requests.details')}</DialogTitle>
            <EmailStatusBadge status={detailRequest?.emailStatus} />
          </DialogHeader>
          {detailRequest && (
            <div className='space-y-4'>
              <div className='grid gap-4 sm:grid-cols-2'>
                <div>
                  <p className='text-xs font-medium text-muted-foreground'>{t('requests.client')}</p>
                  <p className='text-sm font-semibold'>{detailRequest.clientName}</p>
                  {detailRequest.clientPhone && (
                    <p className='text-xs text-muted-foreground'>{detailRequest.clientPhone}</p>
                  )}
                </div>
                <div className='flex flex-wrap gap-4'>
                  <div>
                    <p className='text-xs font-medium text-muted-foreground'>{t('requests.service')}</p>
                    <p className='text-sm font-semibold'>{detailRequest.service}</p>
                  </div>
                  <div>
                    <p className='text-xs font-medium text-muted-foreground'>{t('requests.status')}</p>
                    <Badge
                      variant='outline'
                      className={`mt-0.5 ${statusStyles[detailRequest.status]}`}
                    >
                      {statusLabel(detailRequest.status)}
                    </Badge>
                  </div>
                </div>
              </div>

              <RequestEmailPanel
                key={detailRequest._id}
                request={detailRequest}
                cooldownSeconds={emailCooldowns.remaining(detailRequest._id)}
                onCooldownStart={() => emailCooldowns.start(detailRequest._id)}
                onStale={() => void liveDetailQuery.refetch()}
              />

              {/* Date pickers */}
              <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                <div>
                  <p className='text-xs font-medium text-muted-foreground mb-1'>{t('requests.startDate')}</p>
                  <DatePicker
                    value={adjustedDate}
                    onChange={handleStartDateSelect}
                    min={today}
                    size='sm'
                    displayFormat='MMM d, yyyy'
                    disabled={detailRequest.status !== 'pending'}
                  />
                </div>
                <div>
                  <p className='text-xs font-medium text-muted-foreground mb-1'>{t('requests.endDate')}</p>
                  <DatePicker
                    value={adjustedEndDate}
                    onChange={setAdjustedEndDate}
                    min={minEndDate}
                    size='sm'
                    displayFormat='MMM d, yyyy'
                    disabled={detailRequest.status !== 'pending'}
                  />
                </div>
              </div>

              {/* Pricing */}
              <div className='rounded-lg border border-border p-3 space-y-2'>
                <div className='flex flex-wrap items-center justify-between gap-2'>
                  <p className='flex items-center gap-1.5 text-xs font-semibold'>
                    <Banknote size={14} className='text-primary' /> {t('requests.pricing')}
                    {detailRequest.status === 'pending' && (
                      <span className='text-destructive'>*</span>
                    )}
                  </p>
                  {detailRequest.status === 'pending' && canUsePricingAssistant && (
                    <AiPriceButton
                      requestId={detailRequest._id}
                      hasEstimate={detailRequest.hasAiPriceEstimate}
                      onEstimate={(price) => setPricingValue(price)}
                    />
                  )}
                </div>
                <div className='flex items-center gap-2'>
                  <PriceInput
                    value={pricingValue}
                    onChange={setPricingValue}
                    placeholder={t('requests.enterPrice')}
                    disabled={detailRequest.status !== 'pending'}
                    className='h-8 text-sm'
                  />
                </div>
                {detailRequest.status === 'pending' &&
                  listedPrice !== null &&
                  pricingValue === listedPrice && (
                    <p className='text-[10px] text-muted-foreground'>
                      {t('requests.listedPriceHint')}
                    </p>
                  )}
                {detailRequest.status === 'pending' && !pricingValue && (
                  <p className='text-[10px] text-destructive'>
                    {t('requests.priceRequired')}
                  </p>
                )}
              </div>

              {/* Client message */}
              {detailRequest.message && (
                <div>
                  <p className='text-xs font-medium text-muted-foreground mb-1'>{t('requests.message')}</p>
                  <div className='rounded-lg bg-muted/50 p-2.5 text-sm'>
                    {detailRequest.message}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className='flex flex-col gap-2 sm:flex-row'>
                {canShowRequestChat(detailRequest.status) && (
                  <Button
                    variant='outline'
                    className='w-full gap-1.5 sm:flex-1'
                    onClick={() => {
                      setDetailOpen(false);
                      setChatRequest(detailRequest);
                      setChatOpen(true);
                    }}
                  >
                    <MessageCircle size={14} /> {t('requests.chatWithClient')}
                  </Button>
                )}
                {detailRequest.status === 'pending' && (
                  <>
                    <div className='flex w-full flex-col items-center gap-1 sm:flex-1'>
                      <Button
                        className='w-full gap-1.5 bg-emerald-600 text-primary-foreground hover:bg-emerald-700'
                        onClick={() => {
                          if (planLimitReached('jobs')) return;
                          setConfirmAction({ type: 'accept', request: detailRequest });
                        }}
                      >
                        <CheckCircle2 size={14} /> {t('requests.accept')}
                      </Button>
                      <PlanUsageHint resource='jobs' />
                    </div>
                    <Button
                      variant='destructive'
                      className='w-full gap-1.5 sm:flex-1'
                      onClick={() => setConfirmAction({ type: 'reject', request: detailRequest })}
                    >
                      <Ban size={14} /> {t('requests.reject')}
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Chat sheet */}
      <RequestChatSheet request={chatRequest} open={chatOpen} onClose={() => setChatOpen(false)} />

      {/* Confirm modals */}
      <ConfirmModal
        open={!!confirmAction}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={
          confirmAction?.type === 'accept'
            ? t('requests.confirmAcceptTitle')
            : confirmAction?.type === 'reject'
            ? t('requests.confirmRejectTitle')
            : confirmAction?.type === 'cancel'
            ? t('requests.confirmCancelTitle')
            : t('requests.confirmDeleteTitle')
        }
        description={
          confirmAction?.type === 'accept'
            ? t('requests.confirmAccept')
            : confirmAction?.type === 'reject'
            ? t('requests.confirmReject')
            : confirmAction?.type === 'cancel'
            ? t('requests.confirmCancel')
            : t('requests.confirmDelete')
        }
        confirmLabel={
          confirmAction?.type === 'accept'
            ? t('requests.accept')
            : confirmAction?.type === 'reject'
            ? t('requests.reject')
            : confirmAction?.type === 'cancel'
            ? t('requests.cancelRequest')
            : t('actions.delete')
        }
        variant={confirmAction?.type === 'accept' ? 'default' : 'destructive'}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
};

export default Requests;
