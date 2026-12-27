'use client';

import { useMemo } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PriceInput } from '@/components/ui/price-input';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useT } from '@/i18n/I18nProvider';
import { formatMoney } from '@/lib/money';
import {
  blockedTaxCodes,
  minimumUpfront,
  previewCharges,
  taxLineName,
  type ChargesFormState,
} from '@/lib/charges';
import type { ChargeValueType, InvoiceSetup, TaxLineInput } from '@/lib/api-client';

// ─── Tax lines ────────────────────────────────────────────────────────────────

interface TaxLinesEditorProps {
  setup: InvoiceSetup;
  currency: string;
  taxes: TaxLineInput[];
  onChange: (taxes: TaxLineInput[]) => void;
  /** Saved defaults apply to every job, so they are percentages only. */
  allowFixed?: boolean;
  disabled?: boolean;
}

/** The tax picker: the country's tax types plus "Other…", with clashing types greyed out. */
export function TaxLinesEditor({
  setup,
  currency,
  taxes,
  onChange,
  allowFixed = true,
  disabled,
}: TaxLinesEditorProps) {
  const t = useT();
  const blocked = useMemo(() => blockedTaxCodes(taxes, setup), [taxes, setup]);
  const notes = useMemo(
    () => new Map(setup.taxTypes.map((type) => [type.code, type.note])),
    [setup.taxTypes]
  );
  const full = taxes.length >= setup.maxTaxLines;

  const update = (idx: number, patch: Partial<TaxLineInput>) =>
    onChange(taxes.map((tax, i) => (i === idx ? { ...tax, ...patch } : tax)));

  const add = (code: string) =>
    onChange([
      ...taxes,
      { code, name: code === setup.customTaxCode ? '' : undefined, type: 'percent', value: 0 },
    ]);

  return (
    <div className='space-y-3'>
      {taxes.map((tax, idx) => {
        const isCustom = tax.code === setup.customTaxCode;
        const note = isCustom ? null : notes.get(tax.code);
        return (
          <div key={`${tax.code}-${idx}`} className='space-y-1'>
            <div className='grid grid-cols-[1fr_96px_96px_36px] items-center gap-2'>
              {isCustom ? (
                <Input
                  value={tax.name ?? ''}
                  onChange={(e) => update(idx, { name: e.target.value })}
                  placeholder={t('charges.customNamePlaceholder')}
                  aria-label={t('charges.customNamePlaceholder')}
                  maxLength={60}
                  disabled={disabled}
                />
              ) : (
                <span className='truncate text-sm font-medium'>{taxLineName(tax, setup)}</span>
              )}
              {allowFixed ? (
                <Select
                  value={tax.type}
                  onValueChange={(type) => update(idx, { type: type as ChargeValueType })}
                  disabled={disabled}
                >
                  <SelectTrigger aria-label={t('charges.taxKind')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='percent'>{t('charges.typePercent')}</SelectItem>
                    <SelectItem value='fixed'>{t('charges.typeFixed')}</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <span className='text-sm text-muted-foreground'>{t('charges.typePercent')}</span>
              )}
              <PriceInput
                value={tax.value}
                onChange={(value) => update(idx, { value })}
                placeholder={tax.type === 'percent' ? '0' : formatMoney(0, currency)}
                aria-label={t('charges.taxValue')}
                disabled={disabled}
              />
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='text-destructive hover:text-destructive'
                onClick={() => onChange(taxes.filter((_, i) => i !== idx))}
                aria-label={t('charges.removeTax')}
                disabled={disabled}
              >
                <Trash2 size={14} />
              </Button>
            </div>
            {note && <p className='text-[11px] text-muted-foreground'>{note}</p>}
          </div>
        );
      })}

      <div className='flex flex-wrap items-center gap-2'>
        <Select value='' onValueChange={add} disabled={disabled || full}>
          <SelectTrigger className='h-8 w-auto gap-1.5 text-xs'>
            <Plus size={14} />
            <SelectValue placeholder={t('charges.addTax')} />
          </SelectTrigger>
          <SelectContent>
            {setup.taxTypes.map((type) => (
              <SelectItem key={type.code} value={type.code} disabled={blocked.has(type.code)}>
                {type.name}
              </SelectItem>
            ))}
            <SelectItem value={setup.customTaxCode}>{t('charges.otherTax')}</SelectItem>
          </SelectContent>
        </Select>
        <p className='text-[11px] text-muted-foreground'>
          {full
            ? t('charges.maxTaxes', { count: setup.maxTaxLines })
            : setup.taxTypes.length === 0
              ? t('charges.noTaxTypes')
              : t('charges.ratesHint')}
        </p>
      </div>
    </div>
  );
}

// ─── Upfront minimum ──────────────────────────────────────────────────────────

interface UpfrontSliderProps {
  id: string;
  floor: number;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/** The least share of the total paid before work starts: from the platform floor to 100%. */
export function UpfrontSlider({ id, floor, value, onChange, disabled }: UpfrontSliderProps) {
  const t = useT();
  return (
    <div className='space-y-2'>
      <div className='flex items-center justify-between'>
        <Label htmlFor={id}>{t('charges.upfrontLabel')}</Label>
        <span className='text-sm font-semibold tabular-nums'>{value}%</span>
      </div>
      <input
        id={id}
        type='range'
        min={floor}
        max={100}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled || floor >= 100}
        className='w-full accent-primary'
      />
      <p className='text-[11px] text-muted-foreground'>{t('charges.upfrontHint', { floor })}</p>
    </div>
  );
}

// ─── Charges form ─────────────────────────────────────────────────────────────

interface ChargesFieldsProps {
  setup: InvoiceSetup;
  currency: string;
  /** The price, or the line items' sum. */
  subtotal: number;
  value: ChargesFormState;
  onChange: (value: ChargesFormState) => void;
  /** Shows the minimum upfront in the summary. */
  minUpfrontPercent?: number;
  disabled?: boolean;
}

/** Discount, delivery and taxes, with the totals the server will work out. */
export default function ChargesFields({
  setup,
  currency,
  subtotal,
  value,
  onChange,
  minUpfrontPercent,
  disabled,
}: ChargesFieldsProps) {
  const t = useT();
  const preview = useMemo(
    () => previewCharges(subtotal, value, currency),
    [subtotal, value, currency]
  );
  const money = (amount: number) => formatMoney(amount, currency, { minimumFractionDigits: 2 });
  const set = (patch: Partial<ChargesFormState>) => onChange({ ...value, ...patch });

  return (
    <div className='space-y-5'>
      <div className='grid gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label>{t('charges.discount')}</Label>
          <div className='flex gap-2'>
            <Select
              value={value.discountType}
              onValueChange={(type) => set({ discountType: type as ChargeValueType })}
              disabled={disabled}
            >
              <SelectTrigger className='w-28 shrink-0' aria-label={t('charges.discountKind')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='percent'>{t('charges.typePercent')}</SelectItem>
                <SelectItem value='fixed'>{t('charges.typeFixed')}</SelectItem>
              </SelectContent>
            </Select>
            <PriceInput
              value={value.discountValue}
              onChange={(discountValue) => set({ discountValue })}
              placeholder='0'
              aria-label={t('charges.discount')}
              disabled={disabled}
            />
          </div>
        </div>
        <div className='space-y-1.5'>
          <Label htmlFor='charges-delivery'>{t('charges.deliveryFee')}</Label>
          <PriceInput
            id='charges-delivery'
            value={value.deliveryFee}
            onChange={(deliveryFee) => set({ deliveryFee })}
            placeholder='0'
            disabled={disabled}
          />
        </div>
      </div>

      <div className='flex items-center justify-between gap-3 rounded-lg border p-3'>
        <div>
          <Label htmlFor='charges-tax-delivery'>{t('charges.taxOnDelivery')}</Label>
          <p className='text-[11px] text-muted-foreground'>{t('charges.taxOnDeliveryHint')}</p>
        </div>
        <Switch
          id='charges-tax-delivery'
          checked={value.taxOnDelivery}
          onCheckedChange={(taxOnDelivery) => set({ taxOnDelivery })}
          disabled={disabled}
        />
      </div>

      <div className='space-y-2'>
        <Label>{t('charges.taxes')}</Label>
        <TaxLinesEditor
          setup={setup}
          currency={currency}
          taxes={value.taxes}
          onChange={(taxes) => set({ taxes })}
          disabled={disabled}
        />
      </div>

      <Separator />

      <dl className='space-y-1.5 text-sm'>
        <SummaryRow label={t('charges.subtotal')} value={money(preview.subtotal)} />
        {preview.discountAmount > 0 && (
          <SummaryRow
            label={
              value.discountType === 'percent'
                ? t('charges.discountPercentLine', { percent: value.discountValue })
                : t('charges.discount')
            }
            value={`−${money(preview.discountAmount)}`}
          />
        )}
        {preview.deliveryFee > 0 && (
          <SummaryRow label={t('charges.deliveryFee')} value={money(preview.deliveryFee)} />
        )}
        {preview.taxes.map(({ line, amount }, idx) => (
          <SummaryRow
            key={`${line.code}-${idx}`}
            label={
              line.type === 'percent'
                ? `${taxLineName(line, setup) || t('charges.otherTax')} (${line.value}%)`
                : taxLineName(line, setup) || t('charges.otherTax')
            }
            value={money(amount)}
          />
        ))}
        <Separator />
        <SummaryRow label={t('charges.total')} value={money(preview.total)} strong />
        {minUpfrontPercent !== undefined && (
          <SummaryRow
            label={t('charges.minUpfrontLine', { percent: minUpfrontPercent })}
            value={money(minimumUpfront(preview.total, minUpfrontPercent, currency))}
          />
        )}
      </dl>
      <p className='text-[11px] text-muted-foreground'>{t('charges.estimateHint')}</p>
    </div>
  );
}

const SummaryRow = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
  <div className={`flex justify-between gap-4 ${strong ? 'text-base font-bold' : ''}`}>
    <dt className={strong ? undefined : 'text-muted-foreground'}>{label}</dt>
    <dd className='tabular-nums'>{value}</dd>
  </div>
);
