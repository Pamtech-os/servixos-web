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

interface DepositDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  job: Job | null;
}

export default function DepositDialog({ open, onOpenChange, job }: DepositDialogProps) {
  const money = useMoney();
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
      toast.error('Missing invoice', { description: 'Select the invoice this deposit pays.' });
      return;
    }
    if (depositAmount < 0.01) {
      toast.error('Invalid amount', { description: 'Amount must be at least 0.01.' });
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
          toast.success('Deposit recorded', {
            description: `${money.format(depositAmount)} deposit recorded for "${job.title}".`,
          });
          onOpenChange(false);
          resetForm();
        },
        onError: (err) => {
          toast.error('Failed to record deposit', { description: getApiErrorMessage(err) });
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
          <DialogTitle>Record Deposit</DialogTitle>
          <DialogDescription>
            Record a deposit payment for &quot;{job?.title}&quot;. This will count toward the 50%
            minimum required to start the job.
          </DialogDescription>
        </DialogHeader>
        <div className='space-y-4 py-2'>
          <div className='space-y-1.5'>
            <Label>Invoice</Label>
            <Select
              value={depositInvoiceId}
              onValueChange={setDepositInvoiceId}
              disabled={invoicesLoading || jobInvoices.length === 0}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    invoicesLoading
                      ? 'Loading invoices...'
                      : jobInvoices.length === 0
                        ? 'No unpaid invoices for this job'
                        : 'Select an invoice'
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
                Create an invoice for this job before recording a deposit.
              </p>
            )}
          </div>
          <div className='space-y-1.5'>
            <Label>Amount ({money.symbol})</Label>
            <PriceInput value={depositAmount} onChange={setDepositAmount} placeholder='0' />
          </div>
          <div className='space-y-1.5'>
            <Label>Payment Method</Label>
            <Select value={depositMode} onValueChange={(v) => setDepositMode(v as PaymentMode)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='bank_transfer'>Bank Transfer</SelectItem>
                <SelectItem value='cash'>Cash</SelectItem>
                <SelectItem value='credit_card'>Credit Card</SelectItem>
                <SelectItem value='cheque'>Cheque</SelectItem>
                <SelectItem value='mobile_money'>Mobile Money</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className='space-y-1.5'>
            <Label>Date</Label>
            <DatePicker value={depositDate} onChange={(d) => d && setDepositDate(d)} />
          </div>
          <div className='space-y-1.5'>
            <Label>Notes</Label>
            <Textarea
              placeholder='Optional notes'
              value={depositNotes}
              onChange={(e) => setDepositNotes(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={handleRecordDeposit}
            disabled={createPayment.isPending || !depositInvoiceId}
          >
            {createPayment.isPending && <Loader2 size={14} className='mr-2 animate-spin' />}
            Record Deposit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
