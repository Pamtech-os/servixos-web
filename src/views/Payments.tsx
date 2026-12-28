'use client';

import { useT } from '@/i18n/I18nProvider';
import { useAccess } from '@/hooks/permissions/use-access';
import { useState } from 'react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Plus,
  Search,
  CheckCircle2,
  Trash2,
  Info,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PriceInput } from '@/components/ui/price-input';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import PaginationControls from '@/components/ui/pagination-controls';
import ConfirmModal from '@/components/ConfirmModal';
import { toast } from '@/components/ui/sonner';
import { usePayments } from '@/hooks/queries/use-payments';
import { useClients } from '@/hooks/queries/use-clients';
import { useInvoices, useOpenInvoices } from '@/hooks/queries/use-invoices';
import { useCreatePayment, useDeletePayment } from '@/hooks/mutations/use-payments';
import { useManualPayments } from '@/hooks/queries/use-online-payments';
import { getApiErrorMessage } from '@/common/network/http-client';
import type { Payment, PaymentMode } from '@/lib/api-client';
import { useMoney } from '@/hooks/use-money';
import { CurrencyIcon } from '@/components/CurrencyIcon';

const ITEMS_PER_PAGE = 20;

const PAYMENT_MODES: PaymentMode[] = [
  'cash',
  'bank_transfer',
  'credit_card',
  'cheque',
  'mobile_money',
];

const Payments = () => {
  const money = useMoney();
  const t = useT();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null);
  const { canDeletePayments } = useAccess();

  const query = {
    search: search || undefined,
    page,
    limit: ITEMS_PER_PAGE,
  };

  const { data, isLoading } = usePayments(query);
  const { data: clientsData } = useClients({ limit: 50 });
  const { data: invoicesData } = useInvoices({ limit: 50, status: 'pending' });

  const createPayment = useCreatePayment();
  const deletePayment = useDeletePayment();
  const manualPayments = useManualPayments();

  const paymentList = data?.data ?? [];
  const meta = data?.meta;
  const statistics = data?.statistics;
  const clientList = clientsData?.data ?? [];
  const invoiceList = invoicesData?.data ?? [];

  // Create form state
  const [formClientId, setFormClientId] = useState('');
  const [formInvoiceId, setFormInvoiceId] = useState('');
  const [formDate, setFormDate] = useState<Date | undefined>(undefined);
  const [formMode, setFormMode] = useState<PaymentMode>('bank_transfer');
  const [formAmount, setFormAmount] = useState(0);
  const [formNotes, setFormNotes] = useState('');
  const { openInvoices, isLoading: openInvoicesLoading } = useOpenInvoices(
    formClientId || undefined
  );

  const resetForm = () => {
    setFormClientId('');
    setFormInvoiceId('');
    setFormDate(undefined);
    setFormMode('bank_transfer');
    setFormAmount(0);
    setFormNotes('');
  };

  const handleClientChange = (clientId: string) => {
    setFormClientId(clientId);
    setFormInvoiceId('');
  };

  // After the first payment only the rest in full can be recorded, so the amount is fixed.
  const selectedInvoice = openInvoices.find((inv) => inv._id === formInvoiceId);
  const fullBalanceOnly = (selectedInvoice?.amountPaid ?? 0) > 0;
  const handleInvoiceChange = (invoiceId: string) => {
    setFormInvoiceId(invoiceId);
    const invoice = openInvoices.find((inv) => inv._id === invoiceId);
    if (invoice && invoice.amountPaid > 0) {
      setFormAmount(Math.round((invoice.totalAmount - invoice.amountPaid) * 100) / 100);
    }
  };

  const handleRecord = () => {
    if (!formClientId || !formInvoiceId || !formDate || !formAmount) {
      toast.error(t('payments.missingFields'), {
        description: t('payments.missingFieldsDescription'),
      });
      return;
    }
    const amount = formAmount;
    if (amount < 0.01) {
      toast.error(t('payments.invalidAmount'), { description: t('payments.minAmount') });
      return;
    }

    createPayment.mutate(
      {
        clientId: formClientId,
        invoiceId: formInvoiceId,
        paymentDate: format(formDate, 'yyyy-MM-dd'),
        paymentMode: formMode,
        amount,
        notes: formNotes.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(t('payments.recorded'), {
            description: t('payments.recordedDescription', { amount: money.format(amount) }),
          });
          setDialogOpen(false);
          resetForm();
        },
        onError: (err) => {
          toast.error(t('payments.recordFailed'), { description: getApiErrorMessage(err) });
        },
      }
    );
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deletePayment.mutate(deleteTarget._id, {
      onSuccess: () => {
        toast.success(t('payments.deleted'));
        setDeleteTarget(null);
      },
      onError: (err) => {
        toast.error(t('payments.deleteFailed'), { description: getApiErrorMessage(err) });
        setDeleteTarget(null);
      },
    });
  };

  const summaryCards = [
    {
      label: t('payments.totalIncome'),
      value: statistics?.totalIncome ?? 0,
      icon: CurrencyIcon,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-500/10',
      currency: true,
      subline: t('payments.exclTax', { tax: money.format(statistics?.totalTax ?? 0) }),
      tooltip: t('payments.totalIncomeTooltip'),
    },
    {
      label: t('payments.received'),
      value: statistics?.received ?? 0,
      icon: CheckCircle2,
      color: 'text-green-600 dark:text-green-400',
      bg: 'bg-green-500/10',
      currency: true,
    },
    {
      label: t('payments.pending'),
      value: statistics?.pending ?? 0,
      icon: AlertTriangle,
      color: 'text-yellow-600 dark:text-yellow-400',
      bg: 'bg-yellow-500/10',
      currency: true,
    },
    {
      label: t('payments.overdue'),
      value: statistics?.overdue ?? 0,
      icon: AlertTriangle,
      color: 'text-yellow-600 dark:text-yellow-400',
      bg: 'bg-yellow-500/10',
      currency: true,
    },
    {
      label: t('payments.outstanding'),
      value: statistics?.outstanding ?? 0,
      icon: AlertTriangle,
      color: 'text-red-600 dark:text-red-400',
      bg: 'bg-red-500/10',
      currency: true,
    },
  ];

  return (
    <div className='space-y-6'>
      {/* Header */}
      <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='font-display text-2xl font-bold md:text-3xl'>{t('payments.title')}</h1>
          <p className='text-sm text-muted-foreground'>
            {manualPayments ? t('payments.subtitle') : t('payments.onlineOnlyHint')}
          </p>
        </div>
        {manualPayments && (
          <Button
            onClick={() => {
              resetForm();
              setDialogOpen(true);
            }}
            className='gradient-bg text-primary-foreground'
          >
            <Plus size={16} className='me-1' /> {t('payments.record')}
          </Button>
        )}
      </div>

      {/* Summary cards */}
      <div className='grid gap-4 sm:grid-cols-3'>
        {summaryCards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <Card>
              <CardContent className='flex items-center gap-3 p-4'>
                <div className={`rounded-lg ${card.bg} p-2.5`}>
                  <card.icon size={20} className={card.color} />
                </div>
                <div>
                  <p className='text-xs text-muted-foreground'>{card.label}</p>
                  {isLoading ? (
                    <Skeleton className='mt-1 h-5 w-20' />
                  ) : (
                    <p className='text-lg font-bold'>
                      {card.currency
                        ? money.format(card.value)
                        : card.value.toLocaleString()}
                    </p>
                  )}
                  {'subline' in card && !isLoading && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <p className='flex cursor-help items-center gap-1 text-xs text-muted-foreground'>
                          <Info size={11} />
                          {card.subline}
                        </p>
                      </TooltipTrigger>
                      <TooltipContent className='max-w-64 text-xs'>{card.tooltip}</TooltipContent>
                    </Tooltip>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Payment History */}
      <Card>
        <CardHeader className='pb-3'>
          <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
            <CardTitle className='text-base'>{t('payments.history')}</CardTitle>
            <div className='flex flex-col gap-2 sm:flex-row sm:items-center'>
              <div className='relative w-full sm:w-56'>
                <Search
                  size={16}
                  className='absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground'
                />
                <Input
                  placeholder={t('payments.search')}
                  className='ps-9'
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                />
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className='space-y-3'>
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className='h-12 w-full' />
              ))}
            </div>
          ) : paymentList.length === 0 ? (
            <p className='py-8 text-center text-sm text-muted-foreground'>
              {t('payments.none')}
            </p>
          ) : (
            <>
              <div className='overflow-x-auto'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('payments.colClient')}</TableHead>
                      <TableHead>{t('payments.colInvoice')}</TableHead>
                      <TableHead>{t('payments.colDate')}</TableHead>
                      <TableHead>{t('payments.colMode')}</TableHead>
                      <TableHead className='text-end'>{t('payments.colAmount')}</TableHead>
                      <TableHead>{t('payments.colStatus')}</TableHead>
                      <TableHead className='text-end'>{t('payments.colActions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paymentList.map((p) => {
                      const client = clientList.find((c) => c._id === p.clientId);
                      const invoice = p.invoiceId
                        ? invoiceList.find((inv) => inv._id === p.invoiceId?.invoiceNumber)
                        : null;
                      const isOnline = p.source === 'online';
                      return (
                        <TableRow key={p._id}>
                          <TableCell className='font-medium'>{client?.name ?? '—'}</TableCell>
                          <TableCell>
                            {invoice?.invoiceNumber ??
                              (p.invoiceId ? p.invoiceId.invoiceNumber : '—')}
                          </TableCell>
                          <TableCell>{format(new Date(p.paymentDate), 'PP')}</TableCell>
                          <TableCell>{t(`paymentMethod.${p.paymentMode}`)}</TableCell>
                          <TableCell className='text-end font-medium'>
                            {money.format(p.amount)}
                          </TableCell>
                          <TableCell>
                            <div className='flex flex-wrap items-center gap-1'>
                              <Badge variant='outline' className='text-muted-foreground'>
                                {t('status.recorded')}
                              </Badge>
                              {isOnline && (
                                <Badge
                                  variant='outline'
                                  className='border-primary/30 bg-primary/10 text-primary'
                                >
                                  {t('payments.online')}
                                </Badge>
                              )}
                              {/* Refunds and dispute responses happen in Stripe; these only report them. */}
                              {(p.refundedAmount ?? 0) > 0 && (
                                <Badge
                                  variant='outline'
                                  className='border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                >
                                  {t('payments.refunded', {
                                    amount: money.format(p.refundedAmount ?? 0),
                                  })}
                                </Badge>
                              )}
                              {(p.disputeStatus === 'open' || p.disputeStatus === 'lost') && (
                                <Badge
                                  variant='outline'
                                  className='border-destructive/30 bg-destructive/10 text-destructive'
                                  title={t(
                                    p.disputeStatus === 'open'
                                      ? 'payments.disputeOpenHint'
                                      : 'payments.disputeLostHint'
                                  )}
                                >
                                  {t('payments.disputed')}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className='text-end'>
                            <div className='flex items-center justify-end gap-1'>
                              {/* Online payments came through Stripe and can't be deleted. */}
                              {!isOnline && canDeletePayments && (
                                <Button
                                  variant='ghost'
                                  size='icon'
                                  aria-label={t('payments.deleteLabel')}
                                  className='h-8 w-8 text-destructive hover:text-destructive'
                                  onClick={() => setDeleteTarget(p)}
                                >
                                  <Trash2 size={14} />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {meta && (
                <PaginationControls
                  meta={meta}
                  onPageChange={setPage}
                  className='mt-4 flex items-center justify-between'
                  controlsClassName='flex gap-1'
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Delete confirm */}
      <ConfirmModal
        open={canDeletePayments && !!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={t('payments.deleteTitle')}
        description={t('payments.deleteDescription')}
        confirmLabel={t('actions.delete')}
        onConfirm={handleDelete}
        variant='destructive'
      />

      {/* Record Payment Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>{t('payments.record')}</DialogTitle>
            <DialogDescription>{t('payments.recordDescription')}</DialogDescription>
          </DialogHeader>

          <div className='space-y-4 py-2'>
            <div className='space-y-2'>
              <Label>{t('payments.client')}</Label>
              <Select value={formClientId} onValueChange={handleClientChange}>
                <SelectTrigger>
                  <SelectValue placeholder={t('payments.selectClient')} />
                </SelectTrigger>
                <SelectContent>
                  {clientList.map((c) => (
                    <SelectItem key={c._id} value={c._id}>
                      {c.name} — {c.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-2'>
              <Label>{t('payments.invoice')}</Label>
              <Select
                value={formInvoiceId}
                onValueChange={handleInvoiceChange}
                disabled={!formClientId || openInvoicesLoading || openInvoices.length === 0}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      !formClientId
                        ? t('payments.selectClientFirst')
                        : openInvoicesLoading
                          ? t('payments.loadingInvoices')
                          : openInvoices.length === 0
                            ? t('payments.noUnpaid')
                            : t('payments.selectInvoice')
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {openInvoices.map((inv) => (
                    <SelectItem key={inv._id} value={inv._id}>
                      {inv.invoiceNumber} — {money.format(inv.totalAmount - inv.amountPaid)} due
                      {inv.amountPaid > 0 && ` (${money.format(inv.amountPaid)} paid)`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className='grid grid-cols-2 gap-4'>
              <div className='space-y-2'>
                <Label>{t('payments.date')}</Label>
                <DatePicker value={formDate} onChange={setFormDate} />
              </div>
              <div className='space-y-2'>
                <Label htmlFor='pay-amount'>{t('payments.amount', { symbol: money.symbol })}</Label>
                <PriceInput
                  id='pay-amount'
                  value={formAmount}
                  onChange={setFormAmount}
                  placeholder='0.00'
                  disabled={fullBalanceOnly}
                />
                {fullBalanceOnly && (
                  <p className='text-xs text-muted-foreground'>{t('payments.fullBalanceOnly')}</p>
                )}
              </div>
            </div>

            <div className='space-y-2'>
              <Label>{t('payments.mode')}</Label>
              <Select value={formMode} onValueChange={(v) => setFormMode(v as PaymentMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_MODES.map((mode) => (
                    <SelectItem key={mode} value={mode}>
                      {t(`paymentMethod.${mode}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-2'>
              <Label>
                {t('payments.notes')}{' '}
                <span className='text-muted-foreground'>{t('payments.optional')}</span>
              </Label>
              <Textarea
                placeholder={t('payments.notesPlaceholder')}
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant='outline' onClick={() => setDialogOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              onClick={handleRecord}
              disabled={createPayment.isPending || !formClientId || !formInvoiceId}
              className='gradient-bg text-primary-foreground'
            >
              {createPayment.isPending ? t('payments.recording') : t('payments.record')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Payments;
