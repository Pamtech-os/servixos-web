'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/sonner';
import { TaxLinesEditor, UpfrontSlider } from '@/components/charges/ChargesFields';
import { getApiErrorMessage } from '@/common/network/http-client';
import { useAccess } from '@/hooks/permissions/use-access';
import { useInvoiceSetup } from '@/hooks/queries/use-invoices';
import { useUpdateInvoiceSetup } from '@/hooks/mutations/use-invoices';
import { useT } from '@/i18n/I18nProvider';
import { toTaxLinesInput, validateTaxLines } from '@/lib/charges';
import type { InvoiceSetup, TaxLineInput } from '@/lib/api-client';

interface SetupForm {
  minUpfrontPercent: number;
  taxes: TaxLineInput[];
  taxOnDelivery: boolean;
}

const formFrom = (setup: InvoiceSetup): SetupForm => ({
  minUpfrontPercent: Math.max(setup.minUpfrontFloorPercent, setup.defaults.minUpfrontPercent),
  taxes: setup.defaults.taxes.map(({ code, name, type, value }) => ({ code, name, type, value })),
  taxOnDelivery: setup.defaults.taxOnDelivery,
});

/** The owner's defaults for new jobs and invoices: upfront minimum, taxes and delivery tax. */
export default function InvoiceSetupTab() {
  const t = useT();
  const { isOwner } = useAccess();
  const { data: setup, isLoading, isError, refetch } = useInvoiceSetup();
  const updateSetup = useUpdateInvoiceSetup();
  const [form, setForm] = useState<SetupForm | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (setup && !dirty) setForm(formFrom(setup));
  }, [setup, dirty]);

  const change = (patch: Partial<SetupForm>) => {
    setForm((prev) => (prev ? { ...prev, ...patch } : prev));
    setDirty(true);
  };

  const handleSave = () => {
    if (!setup || !form) return;
    const problem = validateTaxLines(form.taxes, setup);
    if (problem) {
      toast.error(t(problem));
      return;
    }
    updateSetup.mutate(
      {
        minUpfrontPercent: form.minUpfrontPercent,
        taxes: toTaxLinesInput(form.taxes, setup.customTaxCode),
        taxOnDelivery: form.taxOnDelivery,
      },
      {
        onSuccess: (saved) => {
          setForm(formFrom(saved));
          setDirty(false);
          toast.success(t('invoiceSetup.saved'));
        },
        onError: (err) =>
          toast.error(t('invoiceSetup.saveFailed'), { description: getApiErrorMessage(err) }),
      }
    );
  };

  const readOnly = !isOwner || updateSetup.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('invoiceSetup.title')}</CardTitle>
        <CardDescription>{t('invoiceSetup.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading || (!form && !isError) ? (
          <div className='space-y-3'>
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-24 w-full' />
            <Skeleton className='h-10 w-full' />
          </div>
        ) : isError || !setup || !form ? (
          <div className='space-y-3 py-4 text-center text-sm text-muted-foreground'>
            <p>{t('charges.setupFailed')}</p>
            <Button variant='outline' size='sm' onClick={() => void refetch()}>
              {t('invoiceSetup.retry')}
            </Button>
          </div>
        ) : (
          <div className='space-y-6'>
            <UpfrontSlider
              id='setup-upfront'
              floor={setup.minUpfrontFloorPercent}
              value={form.minUpfrontPercent}
              onChange={(minUpfrontPercent) => change({ minUpfrontPercent })}
              disabled={readOnly}
            />
            {!setup.defaults.minUpfrontPercentSet && (
              <p className='-mt-4 text-[11px] text-muted-foreground'>
                {t('invoiceSetup.platformDefault')}
              </p>
            )}

            <Separator />

            <div className='space-y-2'>
              <Label>{t('invoiceSetup.defaultTaxes')}</Label>
              <p className='text-[11px] text-muted-foreground'>
                {t('invoiceSetup.defaultTaxesHint')}
              </p>
              <TaxLinesEditor
                setup={setup}
                currency={setup.currency}
                taxes={form.taxes}
                onChange={(taxes) => change({ taxes })}
                allowFixed={false}
                disabled={readOnly}
              />
            </div>

            <div className='flex items-center justify-between gap-3 rounded-lg border p-3'>
              <div>
                <Label htmlFor='setup-tax-delivery'>{t('charges.taxOnDelivery')}</Label>
                <p className='text-[11px] text-muted-foreground'>
                  {t('invoiceSetup.taxOnDeliveryHint')}
                </p>
              </div>
              <Switch
                id='setup-tax-delivery'
                checked={form.taxOnDelivery}
                onCheckedChange={(taxOnDelivery) => change({ taxOnDelivery })}
                disabled={readOnly}
              />
            </div>

            {isOwner ? (
              <div className='flex justify-end gap-2'>
                {dirty && (
                  <Button
                    variant='outline'
                    onClick={() => {
                      setForm(formFrom(setup));
                      setDirty(false);
                    }}
                    disabled={updateSetup.isPending}
                  >
                    {t('common.cancel')}
                  </Button>
                )}
                <Button onClick={handleSave} disabled={!dirty || updateSetup.isPending}>
                  {updateSetup.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
                  {t('invoiceSetup.save')}
                </Button>
              </div>
            ) : (
              <p className='text-xs text-muted-foreground'>{t('invoiceSetup.ownerOnly')}</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
