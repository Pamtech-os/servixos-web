'use client';

import { useState } from 'react';
import { format } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PriceInput } from '@/components/ui/price-input';
import { DatePicker } from '@/components/ui/date-picker';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useCreatePayment } from '@/hooks/mutations/use-payments';
import { useOpenInvoices } from '@/hooks/queries/use-invoices';
import type { Job, PaymentMode } from '@/lib/api-client';
import { useMoney } from '@/hooks/use-money';

import { useT } from '@/i18n/I18nProvider';
interface DepositDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: Job | null;
  /** The job's deposit from its workflow; it is not always 50%. */
  depositPercent?: number;
}

export default function DepositDialog({
  open,
  onOpenChange,
  job,
  depositPercent = 50,
}: DepositDialogProps) {
  const money = useMoney();
  const t = useT();
  const [depositAmount, setDepositAmount] = useState(0);
  const [depositMode, setDepositMode] = useState<PaymentMode>('bank_transfer');
  const [depositDate, setDepositDate] = useState<Date>(new Date());
  const [depositNotes, setDepositNotes] = useState('');
  const [depositInvoiceId, setDepositInvoiceId] = useState('');

  const createPayment = useCreatePayment();
  const { openInvoices, isLoading: invoicesLoading } = useOpenInvoices(
    open ? job?.clientId : undefined
  );
  const jobInvoices = openInvoices.filter((inv) => inv.jobId === job?._id);
  // After the first payment only the rest in full can be recorded, so the amount is fixed.
  const fullBalanceOnly =
    (jobInvoices.find((inv) => inv._id === depositInvoiceId)?.amountPaid ?? 0) > 0;
  const handleInvoiceChange = (invoiceId: string) => {
    setDepositInvoiceId(invoiceId);
    const invoice = jobInvoices.find((inv) => inv._id === invoiceId);
    if (invoice && invoice.amountPaid > 0) {
      setDepositAmount(Math.round((invoice.totalAmount - invoice.amountPaid) * 100) / 100);
    }
  };

  const resetForm = () => {
    setDepositInvoiceId('');
    setDepositAmount(0);
    setDepositMode('bank_transfer');
    setDepositDate(new Date());
    setDepositNotes('');
  };

  const handleRecordDeposit = () => {
    if (!job) return;
    if (!depositInvoiceId) {
      toast.error(t('deposit.missingInvoice'), {
        description: t('deposit.missingInvoiceDescription'),
      });
      return;
    }
    if (depositAmount < 0.01) {
      toast.error(t('deposit.invalidAmount'), { description: t('deposit.minAmount') });
      return;
    }
    createPayment.mutate(
      {
        invoiceId: depositInvoiceId,
        clientId: job.clientId,
        paymentDate: format(depositDate, 'yyyy-MM-dd'),
        paymentMode: depositMode,
        amount: depositAmount,
        notes: depositNotes.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(t('deposit.recorded'), {
            description: t('deposit.recordedDescription', {
              amount: money.format(depositAmount),
              title: job.title,
            }),
          });
          onOpenChange(false);
          resetForm();
        },
        onError: (err) => {
          toast.error(t('deposit.failed'), { description: getApiErrorMessage(err) });
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) resetForm();
      }}
    >
      <DialogContent className='sm:max-w-sm'>
        <DialogHeader>
          <DialogTitle>{t('deposit.title')}</DialogTitle>
          <DialogDescription>
            {t('charges.recordPaymentDescription', { title: job?.title ?? '', percent: depositPercent })}
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-4 py-2'>
          <div className='space-y-1.5'>
            <Label>{t('deposit.invoice')}</Label>
            <Select
              value={depositInvoiceId}
              onValueChange={handleInvoiceChange}
              disabled={invoicesLoading || jobInvoices.length === 0}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    invoicesLoading
                      ? t('deposit.loadingInvoices')
                      : jobInvoices.length === 0
                        ? t('deposit.noUnpaid')
                        : t('deposit.selectInvoice')
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {jobInvoices.map((inv) => (
                  <SelectItem key={inv._id} value={inv._id}>
                    {inv.invoiceNumber} — {money.format(inv.totalAmount - inv.amountPaid)} due
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!invoicesLoading && jobInvoices.length === 0 && (
              <p className='text-xs text-muted-foreground'>
                {t('deposit.createInvoiceFirst')}
              </p>
            )}
          </div>
          <div className='space-y-1.5'>
            <Label>{t('deposit.amount', { symbol: money.symbol })}</Label>
            <PriceInput
              value={depositAmount}
              onChange={setDepositAmount}
              placeholder='0'
              disabled={fullBalanceOnly}
            />
            {fullBalanceOnly && (
              <p className='text-xs text-muted-foreground'>{t('payments.fullBalanceOnly')}</p>
            )}
          </div>
          <div className='space-y-1.5'>
            <Label>{t('deposit.method')}</Label>
            <Select value={depositMode} onValueChange={(v) => setDepositMode(v as PaymentMode)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='bank_transfer'>{t('paymentMethod.bank_transfer')}</SelectItem>
                <SelectItem value='cash'>{t('paymentMethod.cash')}</SelectItem>
                <SelectItem value='credit_card'>{t('paymentMethod.credit_card')}</SelectItem>
                <SelectItem value='cheque'>{t('paymentMethod.cheque')}</SelectItem>
                <SelectItem value='mobile_money'>{t('paymentMethod.mobile_money')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className='space-y-1.5'>
            <Label>{t('deposit.date')}</Label>
            <DatePicker value={depositDate} onChange={(d) => d && setDepositDate(d)} />
          </div>
          <div className='space-y-1.5'>
            <Label>{t('deposit.notes')}</Label>
            <Textarea
              placeholder={t('deposit.notesPlaceholder')}
              value={depositNotes}
              onChange={(e) => setDepositNotes(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={handleRecordDeposit}
            disabled={createPayment.isPending || !depositInvoiceId}
          >
            {createPayment.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
            {t('deposit.title')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
