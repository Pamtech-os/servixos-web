'use client';

import { useMemo } from 'react';
import { useMoney } from '@/hooks/use-money';
import { useT } from '@/i18n/I18nProvider';
import { cn } from '@/lib/utils';
import { initialChargesForm, minimumUpfront, previewCharges } from '@/lib/charges';
import type { Job } from '@/lib/api-client';

interface JobChargesSummaryProps {
  job: Job;
  /** The workflow's upfront percent (the contract's, else the job's or the business default). */
  upfrontPercent?: number;
  className?: string;
}

/**
 * How the job's total is made up. Job tax lines carry no amounts (they are priced when invoiced),
 * so the lines are worked out the way the server does; the total is the server's.
 */
export default function JobChargesSummary({ job, upfrontPercent, className }: JobChargesSummaryProps) {
  const t = useT();
  const { currency, format } = useMoney();
  const preview = useMemo(
    () =>
      job.charges && job.price != null
        ? previewCharges(job.price, initialChargesForm(job.charges, undefined), currency)
        : null,
    [job.charges, job.price, currency]
  );
  const total = job.totalAmount ?? job.price ?? 0;
  const percent = job.minUpfrontPercent ?? upfrontPercent;
  const money = (amount: number) => format(amount, { minimumFractionDigits: 2 });

  const rows: { label: string; value: string }[] = [];
  if (preview) {
    rows.push({ label: t('charges.servicePrice'), value: money(preview.subtotal) });
    if (preview.discountAmount > 0) {
      const discount = job.charges?.discount;
      rows.push({
        label:
          discount?.type === 'percent'
            ? t('charges.discountPercentLine', { percent: discount.value })
            : t('charges.discount'),
        value: `−${money(preview.discountAmount)}`,
      });
    }
    if (preview.deliveryFee > 0) {
      rows.push({ label: t('charges.deliveryFee'), value: money(preview.deliveryFee) });
    }
    for (const { line, amount } of preview.taxes) {
      const name = line.name || line.code;
      rows.push({
        label: line.type === 'percent' ? `${name} (${line.value}%)` : name,
        value: money(amount),
      });
    }
  }
  if (!rows.length && percent === undefined) return null;

  return (
    <dl className={cn('space-y-1 rounded-lg border bg-muted/30 p-3 text-xs', className)}>
      {rows.map((row, idx) => (
        <div key={`${row.label}-${idx}`} className='flex justify-between gap-4'>
          <dt className='text-muted-foreground'>{row.label}</dt>
          <dd className='tabular-nums'>{row.value}</dd>
        </div>
      ))}
      <div className='flex justify-between gap-4 font-semibold'>
        <dt>{t('charges.total')}</dt>
        <dd className='tabular-nums'>{money(total)}</dd>
      </div>
      {percent !== undefined && (
        <div className='flex justify-between gap-4'>
          <dt className='text-muted-foreground'>{t('charges.minUpfrontLine', { percent })}</dt>
          <dd className='tabular-nums'>{money(minimumUpfront(total, percent, currency))}</dd>
        </div>
      )}
    </dl>
  );
}
