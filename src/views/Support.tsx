'use client';

import { useSearchParams } from 'next/navigation';
import { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { motion } from 'framer-motion';
import { LifeBuoy, Loader2, Plus, Send } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import PaginationControls from '@/components/ui/pagination-controls';
import { toast } from '@/components/ui/sonner';
import { useSupportTickets, useSupportTicket } from '@/hooks/queries/use-support-tickets';
import {
  useCreateSupportTicket,
  useReplySupportTicket,
} from '@/hooks/mutations/use-support-tickets';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { useAccess } from '@/hooks/permissions/use-access';
import { useAuth } from '@/contexts/AuthContext';
import { supportTickets } from '@/lib/api-client';
import { getApiErrorMessage } from '@/common/network/http-client';
import { format } from 'date-fns';
import { OPEN_TICKET_EVENT } from '@/lib/open-ticket';
import type {
  SupportTicket,
  TicketPriority,
  TicketCategory,
  CreateSupportTicketInput,
  TicketReply,
} from '@/lib/api-client';

const ITEMS_PER_PAGE = 15;

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  low: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  medium: 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20',
  high: 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20',
  urgent: 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
};

const STATUS_STYLES: Record<string, string> = {
  open: 'bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20',
  in_progress: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  resolved: 'bg-muted text-muted-foreground border-border',
  closed: 'bg-muted text-muted-foreground border-border',
};

const STATUS_LABELS: Record<string, TranslationKey> = {
  open: 'support.stOpen',
  in_progress: 'support.stInProgress',
  resolved: 'support.stResolved',
  closed: 'support.stClosed',
};

const PRIORITY_LABELS: Record<TicketPriority, TranslationKey> = {
  low: 'support.prLow',
  medium: 'support.prMedium',
  high: 'support.prHigh',
  urgent: 'support.prUrgent',
};

const CATEGORY_LABELS: Record<string, TranslationKey> = {
  Technical: 'support.catTechnical',
  Account: 'support.catAccount',
  Billing: 'support.catBilling',
  General: 'support.catGeneral',
};

type T = ReturnType<typeof useT>;
const statusLabel = (status: string, t: T) =>
  STATUS_LABELS[status] ? t(STATUS_LABELS[status]) : status;
const priorityLabel = (priority: string, t: T) =>
  priority in PRIORITY_LABELS ? t(PRIORITY_LABELS[priority as TicketPriority]) : priority;
const categoryLabel = (category: string, t: T) =>
  CATEGORY_LABELS[category] ? t(CATEGORY_LABELS[category]) : category;

function TicketReplies({
  replies,
  hasEarlier,
  loadingEarlier,
  onLoadEarlier,
}: {
  replies: TicketReply[];
  hasEarlier: boolean;
  loadingEarlier: boolean;
  onLoadEarlier: () => void;
}) {
  const t = useT();
  const endRef = useRef<HTMLLIElement>(null);
  const latestId = replies.at(-1)?.id;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [latestId]);

  return (
    <div>
      <p className='text-xs font-medium uppercase tracking-wide text-muted-foreground'>
        {t('support.conversation')}
      </p>
      {replies.length === 0 ? (
        <p className='mt-1 text-sm text-muted-foreground'>{t('support.noReplies')}</p>
      ) : (
        <ul className='mt-2 max-h-72 space-y-3 overflow-y-auto pe-1'>
          {hasEarlier && (
            <li>
              <Button
                type='button'
                variant='ghost'
                size='sm'
                className='w-full text-xs'
                onClick={onLoadEarlier}
                disabled={loadingEarlier}
              >
                {loadingEarlier && <Loader2 className='animate-spin' />}
                {t('support.loadEarlier')}
              </Button>
            </li>
          )}
          {replies.map((reply, index) => {
            const fromSupport = reply.authorType === 'admin';
            return (
              <li
                key={reply.id ?? `${reply.createdAt}-${index}`}
                ref={index === replies.length - 1 ? endRef : undefined}
                className={`rounded-lg border p-3 ${fromSupport ? 'border-primary/30 bg-primary/5' : 'bg-muted/40'}`}
              >
                <div className='flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5'>
                  <p className='text-sm font-medium'>
                    {fromSupport
                      ? `${reply.authorName} · ${t('support.supportTeam')}`
                      : reply.authorName || t('support.you')}
                  </p>
                  <time dateTime={reply.createdAt} className='text-xs text-muted-foreground'>
                    {format(new Date(reply.createdAt), 'PPp')}
                  </time>
                </div>
                <p className='mt-1 whitespace-pre-wrap break-words text-sm'>{reply.content}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The business side of the conversation: the requester or the owner may answer until it is closed. */
function TicketReplyForm({ ticketId }: { ticketId: string }) {
  const t = useT();
  const [content, setContent] = useState('');
  const reply = useReplySupportTicket(ticketId);

  const send = () => {
    const text = content.trim();
    if (!text || reply.isPending) return;
    reply.mutate(text, {
      onSuccess: () => setContent(''),
      onError: (err) => toast.error(getApiErrorMessage(err, t('support.replyFailed'))),
    });
  };

  return (
    <div className='space-y-2'>
      <Label htmlFor='ticket-reply'>{t('support.replyLabel')}</Label>
      <Textarea
        id='ticket-reply'
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            send();
          }
        }}
        placeholder={t('support.replyPlaceholder')}
        rows={3}
        className='resize-none'
      />
      <div className='flex justify-end'>
        <Button
          type='button'
          size='sm'
          onClick={send}
          disabled={!content.trim() || reply.isPending}
        >
          {reply.isPending ? <Loader2 className='animate-spin' /> : <Send />}
          {t('support.sendReply')}
        </Button>
      </div>
    </div>
  );
}

function TicketDetailDialog({
  ticketId,
  open,
  onOpenChange,
}: {
  ticketId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const t = useT();
  const { data: ticket, isLoading } = useSupportTicket(ticketId);
  const { businessId } = useBusinessAuth();
  const { isOwner } = useAccess();
  const { auth } = useAuth();
  // Older pages of the conversation, fetched on demand and kept for this ticket only.
  const [earlier, setEarlier] = useState<{
    ticketId: string;
    items: TicketReply[];
    hasMore: boolean;
  } | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const older = earlier?.ticketId === ticketId ? earlier : null;
  const conversation = [...(older?.items ?? []), ...(ticket?.replies ?? [])];
  const hasEarlier = older ? older.hasMore : !!ticket?.hasMoreReplies;
  const canReply =
    !!ticket &&
    ticket.status !== 'closed' &&
    (isOwner || (!!auth.user?.id && ticket.requesterId === auth.user.id));

  const loadEarlier = async () => {
    const oldest = conversation[0];
    if (!oldest?.id) return;
    setLoadingEarlier(true);
    try {
      const page = await supportTickets.replies(businessId, ticketId, oldest.id);
      setEarlier({
        ticketId,
        items: [...page.items, ...(older?.items ?? [])],
        hasMore: page.hasMore,
      });
    } catch (err) {
      toast.error(getApiErrorMessage(err, t('support.loadEarlierFailed')));
    } finally {
      setLoadingEarlier(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='w-full max-w-lg'>
        <DialogHeader>
          <DialogTitle>
            {isLoading ? <Skeleton className='h-5 w-40' /> : ticket?.ticketNumber}
          </DialogTitle>
          {!isLoading && ticket && (
            <DialogDescription className='text-sm text-muted-foreground'>
              {t('support.created', {
                category: categoryLabel(ticket.category, t),
                date: format(new Date(ticket.createdAt), 'PPP'),
              })}
            </DialogDescription>
          )}
        </DialogHeader>

        {isLoading ? (
          <div className='space-y-3'>
            <Skeleton className='h-4 w-full' />
            <Skeleton className='h-4 w-3/4' />
            <Skeleton className='h-16 w-full' />
          </div>
        ) : ticket ? (
          <div className='space-y-4'>
            <div className='flex flex-wrap items-center gap-2'>
              <Badge className={`whitespace-nowrap border text-xs font-medium ${STATUS_STYLES[ticket.status] ?? ''}`}>
                {statusLabel(ticket.status, t)}
              </Badge>
              <Badge
                className={`whitespace-nowrap border text-xs font-medium capitalize ${PRIORITY_STYLES[ticket.priority]}`}
              >
                {priorityLabel(ticket.priority, t)}
              </Badge>
            </div>
            <div>
              <p className='text-xs font-medium uppercase tracking-wide text-muted-foreground'>
                {t('support.subject')}
              </p>
              <p className='mt-0.5 text-sm font-medium'>{ticket.subject}</p>
            </div>
            {ticket.description && (
              <div>
                <p className='text-xs font-medium uppercase tracking-wide text-muted-foreground'>
                  {t('support.description')}
                </p>
                <p className='mt-0.5 whitespace-pre-wrap text-sm'>{ticket.description}</p>
              </div>
            )}
            <TicketReplies
              replies={conversation}
              hasEarlier={hasEarlier}
              loadingEarlier={loadingEarlier}
              onLoadEarlier={() => void loadEarlier()}
            />
            {canReply ? (
              <TicketReplyForm ticketId={ticket._id} />
            ) : ticket.status === 'closed' ? (
              <p className='text-xs text-muted-foreground'>{t('support.closedNoReplies')}</p>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

type FormValues = CreateSupportTicketInput;

function CreateTicketDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const t = useT();
  const createMutation = useCreateSupportTicket();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: { subject: '', description: '', priority: 'medium', category: 'General' },
  });

  const priority = watch('priority');
  const category = watch('category');

  const onSubmit = async (data: FormValues) => {
    try {
      await createMutation.mutateAsync(data);
      toast.success(t('support.submitted'));
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent className='w-full max-w-lg'>
        <DialogHeader>
          <DialogTitle>{t('support.newTitle')}</DialogTitle>
          <DialogDescription>
            {t('support.newBody')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className='space-y-4'>
          <div className='space-y-1.5'>
            <Label htmlFor='subject'>{t('support.subject')}</Label>
            <Input
              id='subject'
              placeholder={t('support.subjectPlaceholder')}
              {...register('subject', {
                required: t('support.subjectRequired'),
                minLength: { value: 5, message: t('support.min5') },
              })}
            />
            {errors.subject && (
              <p className='text-xs text-destructive'>{errors.subject.message}</p>
            )}
          </div>

          <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label>{t('support.priority')}</Label>
              <Select
                value={priority}
                onValueChange={(v) => setValue('priority', v as TicketPriority)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='low'>{t('support.prLow')}</SelectItem>
                  <SelectItem value='medium'>{t('support.prMedium')}</SelectItem>
                  <SelectItem value='high'>{t('support.prHigh')}</SelectItem>
                  <SelectItem value='urgent'>{t('support.prUrgent')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1.5'>
              <Label>{t('support.category')}</Label>
              <Select
                value={category}
                onValueChange={(v) => setValue('category', v as TicketCategory)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='Technical'>{t('support.catTechnical')}</SelectItem>
                  <SelectItem value='Account'>{t('support.catAccount')}</SelectItem>
                  <SelectItem value='Billing'>{t('support.catBilling')}</SelectItem>
                  <SelectItem value='General'>{t('support.catGeneral')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className='space-y-1.5'>
            <Label htmlFor='description'>{t('support.description')}</Label>
            <Textarea
              id='description'
              rows={4}
              placeholder={t('support.descPlaceholder')}
              {...register('description', {
                required: t('support.descRequired'),
                minLength: { value: 10, message: t('support.min10') },
              })}
            />
            {errors.description && (
              <p className='text-xs text-destructive'>{errors.description.message}</p>
            )}
          </div>

          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
              {t('support.cancel')}
            </Button>
            <Button type='submit' disabled={createMutation.isPending}>
              {createMutation.isPending ? t('support.submitting') : t('support.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TicketRow({
  ticket,
  index,
  onClick,
}: {
  ticket: SupportTicket;
  index: number;
  onClick: () => void;
}) {
  const t = useT();
  return (
    <motion.tr
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
      className='cursor-pointer border-b transition-colors hover:bg-muted/50'
      onClick={onClick}
    >
      <TableCell className='font-mono text-xs text-muted-foreground'>{ticket.ticketNumber}</TableCell>
      <TableCell className='max-w-xs'>
        <span className='line-clamp-1 text-sm font-medium'>{ticket.subject}</span>
      </TableCell>
      <TableCell>
        <Badge className={`whitespace-nowrap border text-xs font-medium ${STATUS_STYLES[ticket.status] ?? ''}`}>
          {statusLabel(ticket.status, t)}
        </Badge>
      </TableCell>
      <TableCell>
        <Badge
          className={`whitespace-nowrap border text-xs font-medium capitalize ${PRIORITY_STYLES[ticket.priority]}`}
        >
          {priorityLabel(ticket.priority, t)}
        </Badge>
      </TableCell>
      <TableCell className='text-xs text-muted-foreground'>{categoryLabel(ticket.category, t)}</TableCell>
      <TableCell className='text-xs text-muted-foreground'>
        {format(new Date(ticket.createdAt), 'PP')}
      </TableCell>
    </motion.tr>
  );
}

function TicketCard({
  ticket,
  index,
  onClick,
}: {
  ticket: SupportTicket;
  index: number;
  onClick: () => void;
}) {
  const t = useT();
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.03 }}
    >
      <Card className='card-shadow cursor-pointer p-3 transition-colors hover:bg-muted/30' onClick={onClick}>
        <div className='flex items-start justify-between gap-2'>
          <div className='min-w-0 flex-1'>
            <div className='flex items-center gap-1.5'>
              <span className='font-mono text-xs text-muted-foreground'>{ticket.ticketNumber}</span>
              <span className='text-xs text-muted-foreground'>·</span>
              <span className='text-xs text-muted-foreground'>{categoryLabel(ticket.category, t)}</span>
            </div>
            <p className='mt-0.5 line-clamp-1 text-sm font-medium'>{ticket.subject}</p>
            <p className='mt-0.5 text-xs text-muted-foreground'>
              {format(new Date(ticket.createdAt), 'PP')}
            </p>
          </div>
          <div className='flex flex-col items-end gap-1'>
            <Badge className={`whitespace-nowrap border text-xs font-medium ${STATUS_STYLES[ticket.status] ?? ''}`}>
              {statusLabel(ticket.status, t)}
            </Badge>
            <Badge
              className={`whitespace-nowrap border text-xs font-medium capitalize ${PRIORITY_STYLES[ticket.priority]}`}
            >
              {priorityLabel(ticket.priority, t)}
            </Badge>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

const Support = () => {
  const t = useT();
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  // Deep link /support?ticket=<id> (from a "ticket resolved" notification) opens that ticket. Read
  // from the router: on a client navigation window.location still holds the previous page's URL.
  const ticketParam = useSearchParams().get('ticket');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(ticketParam);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('ticket')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    const onOpen = (e: Event) => setSelectedTicketId((e as CustomEvent<string>).detail);
    window.addEventListener(OPEN_TICKET_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_TICKET_EVENT, onOpen);
  }, []);

  const { data, isLoading } = useSupportTickets({ page, limit: ITEMS_PER_PAGE });

  const tickets = data?.data ?? [];
  const paginationMeta = data?.meta;

  return (
    <div className='space-y-4 sm:space-y-6'>
      <div className='flex items-start justify-between gap-3'>
        <div>
          <h1 className='text-xl font-bold tracking-tight sm:text-2xl'>{t('support.title')}</h1>
          <p className='text-sm text-muted-foreground'>{t('support.subtitle')}</p>
        </div>
        <Button size='sm' onClick={() => setCreateOpen(true)}>
          <Plus size={16} className='me-1.5' />
          {t('support.newTicket')}
        </Button>
      </div>

      {isLoading ? (
        <div className='space-y-3'>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className='h-12 rounded-lg' />
          ))}
        </div>
      ) : (
        <>
          <div className='space-y-3 md:hidden'>
            {tickets.length === 0 ? (
              <Card className='card-shadow p-8 text-center'>
                <LifeBuoy className='mx-auto mb-2 h-8 w-8 opacity-40' />
                <p className='text-sm text-muted-foreground'>{t('support.noTickets')}</p>
                <Button size='sm' className='mt-3' onClick={() => setCreateOpen(true)}>
                  {t('support.submitFirst')}
                </Button>
              </Card>
            ) : (
              tickets.map((ticket, i) => (
                <TicketCard
                  key={ticket._id}
                  ticket={ticket}
                  index={i}
                  onClick={() => setSelectedTicketId(ticket._id)}
                />
              ))
            )}
          </div>

          <Card className='card-shadow hidden overflow-hidden md:block'>
            <div className='overflow-x-auto'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className='w-24 whitespace-nowrap'>{t('support.ticketNo')}</TableHead>
                  <TableHead>{t('support.subject')}</TableHead>
                  <TableHead className='w-32 whitespace-nowrap'>{t('support.status')}</TableHead>
                  <TableHead className='w-24 whitespace-nowrap'>{t('support.priority')}</TableHead>
                  <TableHead className='w-28 whitespace-nowrap'>{t('support.category')}</TableHead>
                  <TableHead className='w-32 whitespace-nowrap'>{t('support.createdCol')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tickets.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className='py-12 text-center text-muted-foreground'>
                      <LifeBuoy className='mx-auto mb-2 h-8 w-8 opacity-40' />
                      {t('support.noTicketsTable')}
                    </TableCell>
                  </TableRow>
                ) : (
                  tickets.map((ticket, i) => (
                    <TicketRow
                      key={ticket._id}
                      ticket={ticket}
                      index={i}
                      onClick={() => setSelectedTicketId(ticket._id)}
                    />
                  ))
                )}
              </TableBody>
            </Table>
            </div>
          </Card>

          {paginationMeta && (
            <PaginationControls
              meta={paginationMeta}
              onPageChange={setPage}
              className='flex items-center justify-between gap-2 border-t px-1 py-3 sm:px-2 md:rounded-b-lg md:border md:px-4'
              controlsClassName='flex gap-1'
            />
          )}
        </>
      )}

      <CreateTicketDialog open={createOpen} onOpenChange={setCreateOpen} />

      {selectedTicketId && (
        <TicketDetailDialog
          ticketId={selectedTicketId}
          open={!!selectedTicketId}
          onOpenChange={(v) => {
            if (!v) setSelectedTicketId(null);
          }}
        />
      )}
    </div>
  );
};

export default Support;
