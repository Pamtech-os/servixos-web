'use client';

import { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { toast } from '@/components/ui/sonner';
import { useI18n, useT } from '@/i18n/I18nProvider';
import { useBusinessCategories } from '@/hooks/queries/use-business-categories';
import { useSignupCountries } from '@/hooks/queries/use-countries';
import { useSubmitProfileChange } from '@/hooks/mutations/use-profile-changes';
import type { ProfileChangeInput, ProfileIdentity } from '@/lib/api-client';

interface ProfileChangeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  identity: ProfileIdentity;
}

type FormValues = Required<Omit<ProfileChangeInput, 'reason'>>;

function initialValues(identity: ProfileIdentity): FormValues {
  return {
    businessName: identity.businessName,
    categoryId: identity.categoryId,
    categoryName: identity.categoryName,
    description: identity.description ?? '',
    businessEmail: identity.businessEmail ?? '',
    businessPhone: identity.businessPhone ?? '',
    timezone: identity.timezone,
    firstName: identity.firstName,
    lastName: identity.lastName,
    ownerPhone: identity.ownerPhone ?? '',
    country: identity.country ?? '',
  };
}

function timezones(current: string): string[] {
  const all =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return all.includes(current) ? all : [current, ...all];
}

/** The owner's request to change details set at signup; ServixOS reviews it. */
export default function ProfileChangeDialog({
  open,
  onOpenChange,
  identity,
}: ProfileChangeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
        {/* Remounted on each open so the form starts from today's values. */}
        {open && <ProfileChangeForm identity={identity} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function ProfileChangeForm({
  identity,
  onDone,
}: {
  identity: ProfileIdentity;
  onDone: () => void;
}) {
  const t = useT();
  const { language } = useI18n();
  const mutation = useSubmitProfileChange();
  const { data: categories = [] } = useBusinessCategories();
  const { data: countryList } = useSignupCountries();
  const [values, setValues] = useState<FormValues>(() => initialValues(identity));
  const [reason, setReason] = useState('');

  const initial = useMemo(() => initialValues(identity), [identity]);
  const zones = useMemo(() => timezones(identity.timezone), [identity.timezone]);
  const regionNames = useMemo(
    () => new Intl.DisplayNames([language], { type: 'region' }),
    [language]
  );
  const countryCodes = useMemo(() => {
    const codes = (countryList ?? []).map((c) => c.code);
    // A country closed to signups still shows for businesses already there.
    return identity.country && !codes.includes(identity.country)
      ? [identity.country, ...codes]
      : codes;
  }, [countryList, identity.country]);

  const selectedCategory = categories.find((c) => c._id === values.categoryId);
  const isOther = selectedCategory?.slug === 'other';

  const changed = (Object.keys(values) as (keyof FormValues)[]).filter((key) => {
    if (key === 'categoryName') return isOther && values.categoryName !== initial.categoryName;
    return values[key].trim() !== initial[key].trim();
  });
  const canSubmit = changed.length > 0 && reason.trim().length > 0 && !mutation.isPending;

  const set = (key: keyof FormValues) => (value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const submit = async () => {
    const input: ProfileChangeInput = { reason: reason.trim() };
    for (const key of changed) {
      if (key === 'categoryName') continue;
      input[key] = values[key].trim();
    }
    if (isOther && (changed.includes('categoryId') || changed.includes('categoryName'))) {
      input.categoryId = values.categoryId;
      input.categoryName = values.categoryName.trim();
    }
    try {
      const result = await mutation.mutateAsync(input);
      toast.success(result.message);
      onDone();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('settings.profileChanges.submitFailed'));
    }
  };

  const text = (key: keyof FormValues, label: string, type = 'text') => (
    <div className='space-y-2'>
      <Label htmlFor={`pc-${key}`}>{label}</Label>
      <Input
        id={`pc-${key}`}
        type={type}
        value={values[key]}
        onChange={(e) => set(key)(e.target.value)}
      />
    </div>
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('settings.profileChanges.dialogTitle')}</DialogTitle>
        <DialogDescription>{t('settings.profileChanges.dialogDescription')}</DialogDescription>
      </DialogHeader>

      <div className='space-y-5'>
        <section className='space-y-3'>
          <h3 className='text-sm font-semibold'>{t('settings.profileChanges.businessSection')}</h3>
          {text('businessName', t('settings.profileChanges.fields.businessName'))}
          <div className='space-y-2'>
            <Label>{t('settings.profileChanges.fields.category')}</Label>
            <Select value={values.categoryId} onValueChange={set('categoryId')}>
              <SelectTrigger>
                <SelectValue placeholder={identity.categoryName} />
              </SelectTrigger>
              <SelectContent>
                {categories.map((category) => (
                  <SelectItem key={category._id} value={category._id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isOther && text('categoryName', t('settings.profileChanges.otherCategoryName'))}
          <div className='space-y-2'>
            <Label htmlFor='pc-description'>
              {t('settings.profileChanges.fields.description')}
            </Label>
            <Textarea
              id='pc-description'
              rows={3}
              value={values.description}
              onChange={(e) => set('description')(e.target.value)}
            />
          </div>
          <div className='grid gap-3 sm:grid-cols-2'>
            {text('businessEmail', t('settings.profileChanges.fields.businessEmail'), 'email')}
            {text('businessPhone', t('settings.profileChanges.fields.businessPhone'), 'tel')}
          </div>
          <div className='space-y-2'>
            <Label>{t('settings.profileChanges.fields.timezone')}</Label>
            <Select value={values.timezone} onValueChange={set('timezone')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent className='max-h-72'>
                {zones.map((zone) => (
                  <SelectItem key={zone} value={zone}>
                    {zone.replaceAll('_', ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </section>

        <section className='space-y-3'>
          <h3 className='text-sm font-semibold'>{t('settings.profileChanges.ownerSection')}</h3>
          <div className='grid gap-3 sm:grid-cols-2'>
            {text('firstName', t('settings.profileChanges.fields.firstName'))}
            {text('lastName', t('settings.profileChanges.fields.lastName'))}
          </div>
          {text('ownerPhone', t('settings.profileChanges.fields.ownerPhone'), 'tel')}
          <div className='space-y-2'>
            <Label>{t('settings.profileChanges.fields.country')}</Label>
            <Select value={values.country} onValueChange={set('country')}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {countryCodes.map((code) => (
                  <SelectItem key={code} value={code}>
                    {regionNames.of(code) ?? code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className='text-xs text-muted-foreground'>
              {t('settings.profileChanges.countryNote')}
            </p>
          </div>
        </section>

        <div className='space-y-2'>
          <Label htmlFor='pc-reason'>{t('settings.profileChanges.reason')}</Label>
          <Textarea
            id='pc-reason'
            rows={3}
            value={reason}
            placeholder={t('settings.profileChanges.reasonPlaceholder')}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </div>

      <DialogFooter>
        <Button variant='outline' onClick={onDone} disabled={mutation.isPending}>
          {t('common.cancel')}
        </Button>
        <Button onClick={() => void submit()} disabled={!canSubmit}>
          {mutation.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
          {t('settings.profileChanges.send')}
        </Button>
      </DialogFooter>
    </>
  );
}
