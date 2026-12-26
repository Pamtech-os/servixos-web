'use client';

import { useState } from 'react';
import { CheckCircle2, Clock, Info, Loader2, Lock, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import ConfirmModal from '@/components/ConfirmModal';
import ProfileChangeDialog from '@/components/settings/ProfileChangeDialog';
import { useAccess } from '@/hooks/permissions/use-access';
import { useBusinessProfileSettings } from '@/hooks/queries/use-settings';
import { useProfileChanges } from '@/hooks/queries/use-profile-changes';
import { useUpdateBusinessProfileMutation } from '@/hooks/mutations/use-settings';
import { useCancelProfileChange } from '@/hooks/mutations/use-profile-changes';
import { useI18n, useT } from '@/i18n/I18nProvider';
import type { ProfileChangeRequest, ProfileField } from '@/lib/api-client';

/** An outcome stays on screen this long after the review, then the card is quiet again. */
const OUTCOME_VISIBLE_MS = 30 * 24 * 60 * 60 * 1000;

function LockedField({
  id,
  label,
  value,
  multiline = false,
}: {
  id: string;
  label: string;
  value: string | null | undefined;
  multiline?: boolean;
}) {
  const shared = {
    id,
    value: value ?? '',
    readOnly: true,
    disabled: true,
    className: 'cursor-not-allowed opacity-70',
  };
  return (
    <div className='space-y-2'>
      <Label htmlFor={id} className='flex items-center gap-1.5'>
        <Lock size={12} className='text-muted-foreground' aria-hidden />
        {label}
      </Label>
      {multiline ? <Textarea rows={3} {...shared} /> : <Input {...shared} />}
    </div>
  );
}

/** Business tab: onboarding details are read-only; the owner asks ServixOS to change them. */
export default function BusinessProfileTab() {
  const t = useT();
  const { language } = useI18n();
  const { isOwner, canEditSettings } = useAccess();
  const { data: profile, isLoading } = useBusinessProfileSettings();
  const { data: changes } = useProfileChanges(isOwner);
  const updateMutation = useUpdateBusinessProfileMutation();
  const cancelMutation = useCancelProfileChange();
  const [address, setAddress] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (isLoading || !profile) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.business.title')}</CardTitle>
          <CardDescription>{t('settings.business.description')}</CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          <div className='grid gap-4 sm:grid-cols-2'>
            <Skeleton className='h-10 w-full' />
            <Skeleton className='h-10 w-full' />
          </div>
          <Skeleton className='h-20 w-full' />
        </CardContent>
      </Card>
    );
  }

  const identity = changes?.identity;
  const pending = changes?.pending ?? null;
  const latest = changes?.latestReviewed ?? null;
  const showOutcome =
    !pending &&
    latest?.reviewedAt &&
    Date.now() - new Date(latest.reviewedAt).getTime() < OUTCOME_VISIBLE_MS;
  const addressValue = address ?? profile.address ?? '';
  const regionNames = new Intl.DisplayNames([language], { type: 'region' });
  const field = (name: ProfileField) => t(`settings.profileChanges.fields.${name}`);

  const saveAddress = async () => {
    try {
      await updateMutation.mutateAsync({ address: addressValue.trim() });
      setAddress(null);
      toast.success(t('settings.business.saved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('settings.business.saveFailed'));
    }
  };

  const withdraw = async () => {
    if (!pending) return;
    try {
      await cancelMutation.mutateAsync(pending.id);
      toast.success(t('settings.profileChanges.withdrawn'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('settings.profileChanges.submitFailed'));
    } finally {
      setConfirmCancel(false);
    }
  };

  const describeChange = (change: ProfileChangeRequest['changes'][number]) => {
    const show = (value: string | null) =>
      change.field === 'country' && value ? (regionNames.of(value) ?? value) : value || '—';
    const to = change.field === 'category' ? (change.label ?? change.to) : show(change.to);
    return `${field(change.field)}: ${show(change.from)} → ${to}`;
  };

  return (
    <div className='space-y-6'>
      <Card>
        <CardHeader>
          <CardTitle>{t('settings.business.title')}</CardTitle>
          <CardDescription>{t('settings.business.description')}</CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          <div className='flex gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground'>
            <Info size={16} className='mt-0.5 shrink-0' aria-hidden />
            <p>
              {isOwner
                ? t('settings.profileChanges.lockedOwner')
                : t('settings.profileChanges.lockedStaff')}
            </p>
          </div>

          {pending && (
            <div className='space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40'>
              <p className='flex items-center gap-2 font-medium'>
                <Clock size={16} aria-hidden />
                {t('settings.profileChanges.pendingTitle')}
              </p>
              <ul className='list-disc space-y-0.5 ps-5'>
                {pending.changes.map((change) => (
                  <li key={change.field} className='break-words'>
                    {describeChange(change)}
                  </li>
                ))}
              </ul>
              <div className='flex justify-end'>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() => setConfirmCancel(true)}
                  disabled={cancelMutation.isPending}
                >
                  {t('settings.profileChanges.withdraw')}
                </Button>
              </div>
            </div>
          )}

          {showOutcome && latest && (
            <div
              className={
                latest.status === 'approved'
                  ? 'space-y-1 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-sm dark:border-emerald-700 dark:bg-emerald-950/40'
                  : 'space-y-1 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm'
              }
            >
              <p className='flex items-center gap-2 font-medium'>
                {latest.status === 'approved' ? (
                  <CheckCircle2 size={16} aria-hidden />
                ) : (
                  <XCircle size={16} aria-hidden />
                )}
                {latest.status === 'approved'
                  ? t('settings.profileChanges.approvedTitle')
                  : t('settings.profileChanges.rejectedTitle')}
              </p>
              {latest.reviewNote && (
                <p className='whitespace-pre-line text-muted-foreground'>{latest.reviewNote}</p>
              )}
            </div>
          )}

          <div className='grid gap-4 sm:grid-cols-2'>
            <LockedField id='biz-name' label={field('businessName')} value={profile.name} />
            <LockedField id='biz-type' label={field('category')} value={profile.categoryName} />
          </div>
          <LockedField
            id='biz-desc'
            label={field('description')}
            value={profile.description}
            multiline
          />
          <div className='grid gap-4 sm:grid-cols-2'>
            <LockedField id='biz-email' label={field('businessEmail')} value={profile.email} />
            <LockedField id='biz-phone' label={field('businessPhone')} value={profile.phone} />
          </div>
          <LockedField
            id='biz-timezone'
            label={field('timezone')}
            value={(identity?.timezone ?? profile.timezone)?.replaceAll('_', ' ')}
          />

          <div className='space-y-2'>
            <Label htmlFor='biz-address'>{t('settings.profileChanges.address')}</Label>
            <Input
              id='biz-address'
              value={addressValue}
              disabled={!canEditSettings}
              className={canEditSettings ? undefined : 'cursor-not-allowed opacity-70'}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
          {canEditSettings && (
            <div className='flex justify-end'>
              <Button
                className='w-full sm:w-auto'
                onClick={() => void saveAddress()}
                disabled={
                  updateMutation.isPending || addressValue.trim() === (profile.address ?? '')
                }
              >
                {updateMutation.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
                {t('common.save')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {isOwner && identity && (
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.profileChanges.ownerTitle')}</CardTitle>
            <CardDescription>{t('settings.profileChanges.ownerDescription')}</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid gap-4 sm:grid-cols-2'>
              <LockedField id='owner-first' label={field('firstName')} value={identity.firstName} />
              <LockedField id='owner-last' label={field('lastName')} value={identity.lastName} />
            </div>
            <div className='grid gap-4 sm:grid-cols-2'>
              <LockedField
                id='owner-phone'
                label={field('ownerPhone')}
                value={identity.ownerPhone}
              />
              <LockedField
                id='owner-country'
                label={field('country')}
                value={
                  identity.country ? (regionNames.of(identity.country) ?? identity.country) : ''
                }
              />
            </div>
            <div className='flex justify-end'>
              <Button
                className='w-full sm:w-auto'
                onClick={() => setDialogOpen(true)}
                disabled={!!pending}
                title={pending ? t('settings.profileChanges.pendingTitle') : undefined}
              >
                {t('settings.profileChanges.requestChange')}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {isOwner && identity && (
        <ProfileChangeDialog open={dialogOpen} onOpenChange={setDialogOpen} identity={identity} />
      )}
      <ConfirmModal
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={t('settings.profileChanges.withdrawTitle')}
        description={t('settings.profileChanges.withdrawDescription')}
        confirmLabel={t('settings.profileChanges.withdraw')}
        onConfirm={() => void withdraw()}
      />
    </div>
  );
}
