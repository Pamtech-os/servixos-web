'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PriceInput } from '@/components/ui/price-input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/sonner';
import ChargesFields, { UpfrontSlider } from '@/components/charges/ChargesFields';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useInvoiceSetup } from '@/hooks/queries/use-invoices';
import { useUpdateJob } from '@/hooks/mutations/use-jobs';
import { useMoney } from '@/hooks/use-money';
import { useT } from '@/i18n/I18nProvider';
import {
  initialChargesForm,
  toChargesInput,
  validateCharges,
  type ChargesFormState,
} from '@/lib/charges';
import type { Job } from '@/lib/api-client';

interface JobChargesDialogProps {
  job: Job | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the saved job once the server accepted the charges. */
  onSaved?: (job: Job) => void;
  /** Before a contract or invoice: asks for the charges first, then carries on. */
  mode?: 'edit' | 'beforeBilling';
}

/** Price, discount, delivery, taxes and the upfront minimum of one job. */
export default function JobChargesDialog({
  job,
  open,
  onOpenChange,
  onSaved,
  mode = 'edit',
}: JobChargesDialogProps) {
  const t = useT();
  const { currency: businessCurrency } = useMoney();
  const setupQuery = useInvoiceSetup({ enabled: open });
  const setup = setupQuery.data;
  const currency = setup?.currency ?? businessCurrency;
  const updateJob = useUpdateJob();

  const [price, setPrice] = useState(0);
  const [form, setForm] = useState<ChargesFormState | null>(null);
  const [upfront, setUpfront] = useState(50);

  // Fill the form once per opening, when both the job and the setup are known.
  useEffect(() => {
    if (!open) {
      setForm(null);
      return;
    }
    if (!job || !setup || form) return;
    setPrice(job.price ?? 0);
    setForm(initialChargesForm(job.charges, setup));
    setUpfront(
      Math.max(
        setup.minUpfrontFloorPercent,
        job.minUpfrontPercent ?? setup.defaults.minUpfrontPercent
      )
    );
  }, [open, job, setup, form]);

  const handleSave = () => {
    if (!job || !setup || !form) return;
    if (price <= 0) {
      toast.error(t('charges.priceRequired'));
      return;
    }
    const problem = validateCharges(price, form, setup);
    if (problem) {
      toast.error(t(problem));
      return;
    }
    updateJob.mutate(
      {
        id: job._id,
        input: {
          price,
          charges: toChargesInput(form, setup.customTaxCode),
          minUpfrontPercent: upfront,
        },
      },
      {
        onSuccess: (saved) => {
          toast.success(t('charges.saved'));
          onOpenChange(false);
          onSaved?.(saved);
        },
        onError: (err) =>
          toast.error(t('charges.saveFailed'), { description: getApiErrorMessage(err) }),
      }
    );
  };

  const saving = updateJob.isPending;

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className='max-h-[90dvh] overflow-y-auto sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>
            {mode === 'beforeBilling' ? t('charges.beforeBillingTitle') : t('charges.editTitle')}
          </DialogTitle>
          <DialogDescription>
            {mode === 'beforeBilling'
              ? t('charges.beforeBillingDescription', { title: job?.title ?? '' })
              : t('charges.editDescription', { title: job?.title ?? '' })}
          </DialogDescription>
        </DialogHeader>

        {setupQuery.isError ? (
          <p className='py-6 text-center text-sm text-muted-foreground'>
            {t('charges.setupFailed')}
          </p>
        ) : !setup || !form ? (
          <div className='space-y-3 py-2'>
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-24 w-full' />
          </div>
        ) : (
          <div className='space-y-5 py-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='job-charges-price'>{t('charges.servicePrice')}</Label>
              <PriceInput
                id='job-charges-price'
                value={price}
                onChange={setPrice}
                placeholder='0'
                disabled={saving}
              />
            </div>
            <UpfrontSlider
              id='job-charges-upfront'
              floor={setup.minUpfrontFloorPercent}
              value={upfront}
              onChange={setUpfront}
              disabled={saving}
            />
            <Separator />
            <ChargesFields
              setup={setup}
              currency={currency}
              subtotal={price}
              value={form}
              onChange={setForm}
              minUpfrontPercent={upfront}
              disabled={saving}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant='outline' onClick={() => onOpenChange(false)} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button onClick={handleSave} disabled={saving || !setup || !form}>
            {saving && <Loader2 size={14} className='me-2 animate-spin' />}
            {mode === 'beforeBilling' ? t('charges.saveAndContinue') : t('charges.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
