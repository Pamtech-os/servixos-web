'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Clock,
  Plus,
  Search,
  FileText,
  Trash2,
  Send,
  CheckCircle2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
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
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import ConfirmModal from '@/components/ConfirmModal';
import { toast } from '@/components/ui/sonner';
import { format } from 'date-fns';
import { DateValuePicker } from '@/components/ui/date-picker';
import PaginationControls from '@/components/ui/pagination-controls';
import { PriceInput } from '@/components/ui/price-input';
import ChargesFields, { UpfrontSlider } from '@/components/charges/ChargesFields';
import { useInvoices, useInvoiceSetup } from '@/hooks/queries/use-invoices';
import { useClients } from '@/hooks/queries/use-clients';
import { OPEN_INVOICE_EVENT } from '@/lib/open-invoice';
import { useCreateInvoice, useDeleteInvoice, useSendInvoice, useGetInvoicePdf } from '@/hooks/mutations/use-invoices';
import { getApiErrorMessage, HttpError, isPlanLimitReached } from '@/common/network/http-client';
import {
  isBalanceDueAfterWork,
  type Invoice,
  type InvoiceClient,
  type InvoiceLineItem,
  type InvoiceStatus,
} from '@/lib/api-client';
import {
  initialChargesForm,
  toChargesInput,
  validateCharges,
  type ChargesFormState,
} from '@/lib/charges';
import { useMoney } from '@/hooks/use-money';
import { useT } from '@/i18n/I18nProvider';
import { useAccess } from '@/hooks/permissions/use-access';
import { useStatusLabel } from '@/i18n/status';

function getClientName(clientId: Invoice['clientId']): string {
  if (typeof clientId === 'object' && clientId !== null) return (clientId as InvoiceClient).name;
  return '—';
}

const ITEMS_PER_PAGE = 20;

const emptyLineItem = (): InvoiceLineItem => ({
  description: '',
  quantity: 1,
  unitPrice: 0,
});

const statusColor = (s: InvoiceStatus) => {
  switch (s) {
    case 'paid':
      return 'bg-green-500/10 text-green-600 dark:text-green-400 border-green-500/20';
    case 'pending':
      return 'bg-yellow-500/10 text-yellow-600 dark:text-yellow-400 border-yellow-500/20';
    case 'partial':
      return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20';
  }
};

const Invoices = () => {
  const money = useMoney();
  const t = useT();
  const { canDeleteInvoices } = useAccess();
  const statusLabel = useStatusLabel();
  // Deep link /invoices?invoice=<number> (from a payment notification) finds that invoice.
  const [search, setSearch] = useState(() =>
    typeof window === 'undefined'
      ? ''
      : new URLSearchParams(window.location.search).get('invoice') ?? ''
  );
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Invoice | null>(null);
  const [sendTarget, setSendTarget] = useState<Invoice | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('invoice')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    const onOpen = (e: Event) => {
      setSearch((e as CustomEvent<string>).detail);
      setStatusFilter('all');
      setPage(1);
    };
    window.addEventListener(OPEN_INVOICE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_INVOICE_EVENT, onOpen);
  }, []);

  const query = {
    search: search || undefined,
    status: statusFilter !== 'all' ? statusFilter : undefined,
    page,
    limit: ITEMS_PER_PAGE,
  };

  const { data, isLoading } = useInvoices(query);
  const { data: clientsData } = useClients({ limit: 50 });

  const createInvoice = useCreateInvoice();
  const deleteInvoice = useDeleteInvoice();
  const sendInvoice = useSendInvoice();
  const getPdf = useGetInvoicePdf();

  const invoiceList = data?.data ?? [];
  const meta = data?.meta;
  const statistics = data?.statistics;
  const clientList = clientsData?.data ?? [];

  // Create form state
  const [selectedClientId, setSelectedClientId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([emptyLineItem()]);
  const setupQuery = useInvoiceSetup({ enabled: createOpen });
  const setup = setupQuery.data;
  const [charges, setCharges] = useState<ChargesFormState | null>(null);
  const [minUpfront, setMinUpfront] = useState<number | null>(null);
  const chargesForm = charges ?? initialChargesForm(undefined, setup);
  const upfrontPercent =
    minUpfront ??
    (setup ? Math.max(setup.minUpfrontFloorPercent, setup.defaults.minUpfrontPercent) : 50);

  const subtotal = lineItems.reduce((s, li) => s + li.quantity * li.unitPrice, 0);

  const updateLineItem = (idx: number, field: keyof InvoiceLineItem, value: string | number) => {
    setLineItems((prev) => prev.map((li, i) => (i === idx ? { ...li, [field]: value } : li)));
  };

  const resetForm = () => {
    setSelectedClientId('');
    setInvoiceDate(new Date().toISOString().split('T')[0]);
    setDueDate('');
    setLineItems([emptyLineItem()]);
    setCharges(null);
    setMinUpfront(null);
  };

  const handleCreate = () => {
    if (!selectedClientId) {
      toast.error(t('invoices.validation'), { description: t('invoices.selectClientError') });
      return;
    }
    if (lineItems.some((li) => !li.description || li.quantity < 1 || li.unitPrice < 0)) {
      toast.error(t('invoices.validation'), { description: t('invoices.lineItemsError') });
      return;
    }
    if (!setup) return;
    const problem = validateCharges(subtotal, chargesForm, setup);
    if (problem) {
      toast.error(t('invoices.validation'), { description: t(problem) });
      return;
    }

    createInvoice.mutate(
      {
        clientId: selectedClientId,
        invoiceDate,
        dueDate: dueDate || undefined,
        lineItems,
        ...toChargesInput(chargesForm, setup.customTaxCode),
        minUpfrontPercent: upfrontPercent,
      },
      {
        onSuccess: (inv) => {
          toast.success(t('invoices.created'), {
            description: t('invoices.createdDescription', { number: inv.invoiceNumber }),
          });
          setCreateOpen(false);
          resetForm();
        },
        onError: (err) => {
          if (isPlanLimitReached(err)) return;
          toast.error(t('invoices.createFailed'), { description: getApiErrorMessage(err) });
        },
      },
    );
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    deleteInvoice.mutate(deleteTarget._id, {
      onSuccess: ({ deletedPayments }) => {
        toast.success(t('invoices.deleted'), {
          description:
            deletedPayments > 0
              ? t(
                  deletedPayments === 1
                    ? 'invoices.removedWithPaymentsOne'
                    : 'invoices.removedWithPaymentsOther',
                  { number: deleteTarget.invoiceNumber, count: deletedPayments }
                )
              : t('invoices.removed', { number: deleteTarget.invoiceNumber }),
        });
        setDeleteTarget(null);
      },
      onError: (err) => {
        toast.error(t('invoices.deleteFailed'), { description: getApiErrorMessage(err) });
        setDeleteTarget(null);
      },
    });
  };

  const handleSend = () => {
    if (!sendTarget) return;
    sendInvoice.mutate(sendTarget._id, {
      onSuccess: () => {
        toast.success(t('invoices.onItsWay'), {
          description: t('invoices.onItsWayDescription', { number: sendTarget.invoiceNumber }),
        });
        setSendTarget(null);
      },
      onError: (err) => {
        if (err instanceof HttpError && err.status === 403) {
          toast.error(t('invoices.noPermission'), {
            description: t('invoices.askOwner'),
          });
        } else {
          toast.error(t('invoices.sendFailed'), { description: getApiErrorMessage(err) });
        }
        setSendTarget(null);
      },
    });
  };

  const handleDownloadPdf = (inv: Invoice) => {
    getPdf.mutate(inv._id, {
      onSuccess: ({ pdfUrl }) => {
        window.open(pdfUrl, '_blank');
      },
      onError: (err) => {
        toast.error(t('invoices.pdfFailed'), { description: getApiErrorMessage(err) });
      },
    });
  };

  return (
    <div className='space-y-6'>
      <div className='flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='text-2xl font-bold tracking-tight'>{t('invoices.title')}</h1>
          <p className='text-sm text-muted-foreground'>{t('invoices.subtitle')}</p>
        </div>
        {/* <Button onClick={() => setCreateOpen(true)} className='gap-2'>
          <Plus size={16} /> New Invoice
        </Button> */}
      </div>

      {/* Summary cards */}
      <div className='grid gap-4 sm:grid-cols-2'>
        {isLoading ? (
          <>
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className='h-24 rounded-xl' />
            ))}
          </>
        ) : (
          <>
            {[
              {
                label: t('invoices.totalCollected'),
                value: statistics?.totalCollected ?? 0,
                icon: CheckCircle2,
                color: 'text-green-500',
              },
              {
                label: t('invoices.outstanding'),
                value: statistics?.outstanding ?? 0,
                icon: Clock,
                color: 'text-yellow-500',
              },
            ].map((card, i) => (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <Card className='card-shadow'>
                  <CardHeader className='flex flex-row items-center justify-between pb-2'>
                    <CardTitle className='text-sm font-medium text-muted-foreground'>
                      {card.label}
                    </CardTitle>
                    <card.icon className={`h-5 w-5 ${card.color}`} />
                  </CardHeader>
                  <CardContent>
                    <div className='text-2xl font-bold'>
                      {money.format(card.value)}
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </>
        )}
      </div>

      {/* Filters */}
      <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
        <div className='relative max-w-sm flex-1'>
          <Search className='absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
          <Input
            placeholder={t('invoices.search')}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className='ps-9'
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v as InvoiceStatus | 'all');
            setPage(1);
          }}
        >
          <SelectTrigger className='w-36'>
            <SelectValue placeholder={t('invoices.status')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value='all'>{t('invoices.allStatuses')}</SelectItem>
            <SelectItem value='pending'>{t('status.pending')}</SelectItem>
            <SelectItem value='partial'>{t('status.partial')}</SelectItem>
            <SelectItem value='paid'>{t('status.paid')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className='space-y-3'>
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className='h-12 rounded-lg' />
          ))}
        </div>
      ) : (
        <Card className='card-shadow overflow-hidden'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('invoices.colNumber')}</TableHead>
                <TableHead>{t('invoices.colClient')}</TableHead>
                <TableHead>{t('invoices.colAmount')}</TableHead>
                <TableHead>{t('invoices.colPaid')}</TableHead>
                <TableHead>{t('invoices.colDate')}</TableHead>
                <TableHead>{t('invoices.colDue')}</TableHead>
                <TableHead>{t('invoices.colStatus')}</TableHead>
                <TableHead className='text-end'>{t('invoices.colActions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoiceList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className='py-10 text-center text-muted-foreground'>
                    <FileText className='mx-auto mb-2 h-8 w-8 opacity-40' />
                    {t('invoices.none')}
                  </TableCell>
                </TableRow>
              ) : (
                invoiceList.map((inv, i) => (
                    <motion.tr
                      key={inv._id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.03 }}
                      className='border-b transition-colors hover:bg-muted/50'
                    >
                      <TableCell className='font-medium'>{inv.invoiceNumber}</TableCell>
                      <TableCell>{getClientName(inv.clientId)}</TableCell>
                      <TableCell>{money.format(inv.totalAmount)}</TableCell>
                      <TableCell>{money.format(inv.amountPaid)}</TableCell>
                      <TableCell>
                        {format(new Date(inv.invoiceDate), 'MMM d, yyyy')}
                      </TableCell>
                      <TableCell>
                        {inv.dueDate ? (
                          format(new Date(inv.dueDate), 'MMM d, yyyy')
                        ) : isBalanceDueAfterWork(inv) ? (
                          <span className='text-xs text-muted-foreground'>
                            {t('invoices.balanceAfterWork')}
                          </span>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant='outline' className={statusColor(inv.status)}>
                          {statusLabel(inv.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className='text-end'>
                        <div className='flex items-center justify-end gap-1'>
                          <Button
                            variant='ghost'
                            size='icon'
                            onClick={() => handleDownloadPdf(inv)}
                            title={t('invoices.downloadPdf')}
                          >
                            <FileText size={15} />
                          </Button>
                          {!inv.sentAt && inv.status !== 'paid' && (
                            <Button
                              variant='ghost'
                              size='icon'
                              onClick={() => setSendTarget(inv)}
                              title={t('invoices.sendToClient')}
                            >
                              <Send size={15} />
                            </Button>
                          )}
                          {inv.status === 'pending' && canDeleteInvoices && (
                            <Button
                              variant='ghost'
                              size='icon'
                              onClick={() => setDeleteTarget(inv)}
                              className='text-destructive hover:text-destructive'
                              title={t('actions.delete')}
                            >
                              <Trash2 size={15} />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </motion.tr>
                  ))
              )}
            </TableBody>
          </Table>

          {meta && (
            <PaginationControls
              meta={meta}
              onPageChange={setPage}
              className='flex items-center justify-between border-t px-4 py-3'
              controlsClassName='flex gap-1'
            />
          )}
        </Card>
      )}

      {/* Delete modal */}
      <ConfirmModal
        open={canDeleteInvoices && !!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title={t('invoices.deleteTitle')}
        description={t('invoices.deleteConfirm', { number: deleteTarget?.invoiceNumber ?? '' })}
        confirmLabel={t('actions.delete')}
        onConfirm={handleDelete}
        variant='destructive'
      />

      {/* Send modal */}
      <ConfirmModal
        open={!!sendTarget}
        onOpenChange={(open) => { if (!open) setSendTarget(null); }}
        title={t('invoices.sendTitle')}
        description={t('invoices.sendConfirm', { number: sendTarget?.invoiceNumber ?? '' })}
        confirmLabel={t('invoices.send')}
        onConfirm={handleSend}
      />

      {/* Create Invoice Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-2xl'>
          <DialogHeader>
            <DialogTitle>{t('invoices.createTitle')}</DialogTitle>
          </DialogHeader>

          <div className='space-y-6 py-2'>
            {/* Client */}
            <div>
              <h3 className='mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                {t('invoices.info')}
              </h3>
              <div className='space-y-1.5'>
                <Label>{t('invoices.selectClient')}</Label>
                <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('invoices.chooseClient')} />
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
            </div>

            <Separator />

            {/* Dates */}
            <div>
              <h3 className='mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                {t('invoices.dates')}
              </h3>
              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label>{t('invoices.invoiceDate')}</Label>
                  <DateValuePicker
                    value={invoiceDate}
                    onChange={(d) => d && setInvoiceDate(d)}
                    displayFormat='MMM d, yyyy'
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label>
                    {t('invoices.dueDate')}{' '}
                    <span className='text-muted-foreground'>{t('invoices.optional')}</span>
                  </Label>
                  <DateValuePicker
                    value={dueDate}
                    onChange={setDueDate}
                    min={invoiceDate || undefined}
                    displayFormat='MMM d, yyyy'
                    clearable
                  />
                </div>
              </div>
            </div>

            <Separator />

            {/* Line items */}
            <div>
              <h3 className='mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground'>
                {t('invoices.items')}
              </h3>
              <div className='space-y-3'>
                {lineItems.map((li, idx) => (
                  <div key={idx} className='grid grid-cols-[1fr_80px_100px_40px] items-end gap-2'>
                    <div className='space-y-1.5'>
                      {idx === 0 && <Label>{t('invoices.description')}</Label>}
                      <Input
                        placeholder={t('invoices.descriptionPlaceholder')}
                        value={li.description}
                        onChange={(e) => updateLineItem(idx, 'description', e.target.value)}
                      />
                    </div>
                    <div className='space-y-1.5'>
                      {idx === 0 && <Label>{t('invoices.qty')}</Label>}
                      <Input
                        type='number'
                        min={1}
                        value={li.quantity}
                        onChange={(e) => updateLineItem(idx, 'quantity', Number(e.target.value))}
                      />
                    </div>
                    <div className='space-y-1.5'>
                      {idx === 0 && <Label>{t('invoices.unitPrice')}</Label>}
                      <PriceInput
                        value={li.unitPrice}
                        onChange={(val) => updateLineItem(idx, 'unitPrice', val)}
                        placeholder='0'
                      />
                    </div>
                    <Button
                      variant='ghost'
                      size='icon'
                      className='text-destructive'
                      disabled={lineItems.length === 1}
                      onClick={() => setLineItems((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                ))}
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => setLineItems((prev) => [...prev, emptyLineItem()])}
                >
                  <Plus size={14} className='me-1' /> {t('invoices.addItem')}
                </Button>
              </div>
            </div>

            <Separator />

            {/* Charges and totals */}
            {setup ? (
              <div className='space-y-5'>
                <UpfrontSlider
                  id='invoice-upfront'
                  floor={setup.minUpfrontFloorPercent}
                  value={upfrontPercent}
                  onChange={setMinUpfront}
                />
                <ChargesFields
                  setup={setup}
                  currency={setup.currency}
                  subtotal={subtotal}
                  value={chargesForm}
                  onChange={setCharges}
                  minUpfrontPercent={upfrontPercent}
                />
              </div>
            ) : setupQuery.isError ? (
              <p className='text-sm text-muted-foreground'>{t('charges.setupFailed')}</p>
            ) : (
              <Skeleton className='h-40 w-full' />
            )}
          </div>

          <DialogFooter>
            <Button
              variant='outline'
              onClick={() => {
                setCreateOpen(false);
                resetForm();
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button onClick={handleCreate} disabled={createInvoice.isPending || !setup}>
              {createInvoice.isPending ? t('invoices.creating') : t('invoices.create')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Invoices;
