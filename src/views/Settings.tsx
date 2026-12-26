'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import ConfirmModal from '@/components/ConfirmModal';
import SubscriptionTab from '@/components/settings/SubscriptionTab';
import AiLearningTab from '@/components/settings/AiLearningTab';
import ReferralsTab from '@/components/settings/ReferralsTab';
import OnlinePaymentsTab from '@/components/settings/OnlinePaymentsTab';
import AiCreditsTab from '@/components/settings/AiCreditsTab';
import InvoiceSetupTab from '@/components/settings/InvoiceSetupTab';
import { useAccess } from '@/hooks/permissions/use-access';
import { OPEN_SETTINGS_TAB_EVENT } from '@/lib/open-settings-tab';
import TwoFactorCard from '@/components/two-factor/TwoFactorCard';
import PasswordUpdateForm from '@/components/password/PasswordUpdateForm';
import PinResetDialog from '@/components/pin/PinResetDialog';
import LanguageCard from '@/components/settings/LanguageCard';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n/I18nProvider';
import { toast } from '@/components/ui/sonner';
import {
  Building2,
  Bell,
  Shield,
  CreditCard,
  Loader2,
  Volume2,
  Sparkles,
  Gift,
  Wallet,
  Coins,
  Receipt,
} from 'lucide-react';
import { useSoundAlerts } from '@/hooks/use-sound-alerts';
import { playNotificationSound, unlockAudio } from '@/lib/notification-sound';
import {
  useBusinessProfileSettings,
  useNotificationPreferences,
} from '@/hooks/queries/use-settings';
import {
  useUpdateBusinessProfileMutation,
  useUpdateNotificationsMutation,
  useDeleteAccountMutation,
} from '@/hooks/mutations/use-settings';
import type { NotificationPreferences } from '@/lib/api-client';

// ─── Business tab ─────────────────────────────────────────────────────────────

interface BusinessForm {
  description: string;
}

const BusinessTab = () => {
  const { data: profileData, isLoading } = useBusinessProfileSettings();
  const mutation = useUpdateBusinessProfileMutation();
  const { auth } = useAuth();
  const t = useT();
  const isOwner = auth.userRole === 'owner';

  const {
    register,
    handleSubmit,
    reset,
    formState: { isDirty },
  } = useForm<BusinessForm>({
    defaultValues: { description: '' },
  });

  useEffect(() => {
    if (profileData) {
      reset({ description: profileData.description ?? '' });
    }
  }, [profileData, reset]);

  const onSubmit = handleSubmit(async (values) => {
    if (!isOwner) return;
    try {
      await mutation.mutateAsync(values);
      toast.success(t('settings.business.saved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('settings.business.saveFailed'));
    }
  });

  if (isLoading) {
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('settings.business.title')}</CardTitle>
        <CardDescription>{t('settings.business.description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className='space-y-4'>
          <div className='grid gap-4 sm:grid-cols-2'>
            <div className='space-y-2'>
              <Label htmlFor='biz-name'>{t('settings.business.name')}</Label>
              <Input
                id='biz-name'
                value={profileData?.name ?? ''}
                readOnly
                disabled
                className='cursor-not-allowed opacity-60'
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='biz-type'>{t('settings.business.type')}</Label>
              <Input
                id='biz-type'
                value={profileData?.categoryName ?? ''}
                readOnly
                disabled
                className='cursor-not-allowed opacity-60'
              />
            </div>
          </div>
          <div className='space-y-2'>
            <Label htmlFor='biz-desc'>{t('settings.business.descriptionLabel')}</Label>
            <Textarea
              id='biz-desc'
              rows={3}
              disabled={!isOwner}
              className={isOwner ? undefined : 'cursor-not-allowed opacity-60'}
              {...register('description')}
            />
            {!isOwner && (
              <p className='text-xs text-muted-foreground'>{t('settings.business.ownerOnly')}</p>
            )}
          </div>
          {isOwner && (
            <div className='flex justify-end'>
              <Button
                type='submit'
                className='w-full sm:w-auto'
                disabled={mutation.isPending || !isDirty}
              >
                {mutation.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
                {t('common.save')}
              </Button>
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  );
};

// ─── Notifications tab ────────────────────────────────────────────────────────

const NotificationsTab = () => {
  const { data: notifData, isLoading } = useNotificationPreferences();
  const mutation = useUpdateNotificationsMutation();
  const [prefs, setPrefs] = useState<NotificationPreferences>({
    email: true,
    inApp: true,
    newClient: true,
    payment: true,
  });
  const [savingKey, setSavingKey] = useState<keyof NotificationPreferences | null>(null);

  const soundAlerts = useSoundAlerts();
  const t = useT();

  useEffect(() => {
    // Older responses have no inApp flag; the backend treats that as on.
    if (notifData) setPrefs({ ...notifData, inApp: notifData.inApp ?? true });
  }, [notifData]);

  const handleToggle = async (key: keyof NotificationPreferences, value: boolean) => {
    setPrefs((prev) => ({ ...prev, [key]: value }));
    setSavingKey(key);
    try {
      await mutation.mutateAsync({ [key]: value });
    } catch {
      setPrefs((prev) => ({ ...prev, [key]: !value }));
      toast.error(t('settings.notifications.saveFailed'));
    } finally {
      setSavingKey(null);
    }
  };

  const items: {
    key: keyof NotificationPreferences;
    label: string;
    description: string;
  }[] = [
    {
      key: 'email',
      label: t('settings.notifications.email'),
      description: t('settings.notifications.emailDescription'),
    },
    {
      key: 'inApp',
      label: t('settings.notifications.inApp'),
      description: t('settings.notifications.inAppDescription'),
    },
    {
      key: 'newClient',
      label: t('settings.notifications.newClient'),
      description: t('settings.notifications.newClientDescription'),
    },
    {
      key: 'payment',
      label: t('settings.notifications.payment'),
      description: t('settings.notifications.paymentDescription'),
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('settings.notifications.title')}</CardTitle>
        <CardDescription>{t('settings.notifications.description')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-6'>
        {items.map((item, i) => (
          <div key={item.key}>
            {i > 0 && <Separator className='mb-6' />}
            <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
              <div className='space-y-0.5'>
                <Label>{item.label}</Label>
                <p className='text-sm text-muted-foreground'>{item.description}</p>
              </div>
              <div className='flex items-center gap-2'>
                {savingKey === item.key && (
                  <Loader2 size={14} className='animate-spin text-muted-foreground' />
                )}
                <Switch
                  checked={prefs[item.key]}
                  onCheckedChange={(v) => void handleToggle(item.key, v)}
                  disabled={isLoading || savingKey === item.key}
                />
              </div>
            </div>
          </div>
        ))}

        <Separator />
        <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
          <div className='space-y-0.5'>
            <Label>{t('settings.notifications.sound')}</Label>
            <p className='text-sm text-muted-foreground'>
              {t('settings.notifications.soundDescription')}
            </p>
          </div>
          <div className='flex items-center gap-2'>
            <Button
              variant='outline'
              size='sm'
              onClick={() => void unlockAudio().then(() => playNotificationSound('new_booking'))}
              disabled={!soundAlerts.enabled}
            >
              <Volume2 size={14} /> {t('settings.notifications.testSound')}
            </Button>
            <Switch checked={soundAlerts.enabled} onCheckedChange={soundAlerts.setEnabled} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// ─── Account tab ──────────────────────────────────────────────────────────────

const AccountTab = () => {
  const router = useRouter();
  const { logout } = useAuth();
  const deleteMutation = useDeleteAccountMutation();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [pinResetOpen, setPinResetOpen] = useState(false);
  const t = useT();

  const handlePinReset = ({ signedOut, message }: { signedOut: boolean; message: string }) => {
    setPinResetOpen(false);
    toast.success(message);
    if (!signedOut) return;
    // The server ended every session; leave the signed-in pages straight away.
    logout();
    router.replace('/login');
  };

  const handleDeleteConfirm = async () => {
    setShowDeleteConfirm(false);
    try {
      await deleteMutation.mutateAsync();
      logout();
      router.push('/login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('settings.deleteAccount.failed'));
    }
  };

  return (
    <>
      <div className='space-y-6'>
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.password.title')}</CardTitle>
            <CardDescription>{t('settings.password.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordUpdateForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('pinReset.cardTitle')}</CardTitle>
            <CardDescription>{t('pinReset.cardDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant='outline'
              className='w-full sm:w-auto'
              onClick={() => setPinResetOpen(true)}
            >
              {t('pinReset.cardButton')}
            </Button>
          </CardContent>
        </Card>

        <PinResetDialog
          open={pinResetOpen}
          onOpenChange={setPinResetOpen}
          mode='inApp'
          onReset={handlePinReset}
        />

        <LanguageCard />

        <TwoFactorCard />

        <Card className='border-destructive/30'>
          <CardHeader>
            <CardTitle className='text-destructive'>{t('settings.deleteAccount.title')}</CardTitle>
            <CardDescription>{t('settings.deleteAccount.description')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant='destructive'
              className='w-full sm:w-auto'
              onClick={() => setShowDeleteConfirm(true)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending && <Loader2 size={14} className='me-2 animate-spin' />}
              {t('settings.deleteAccount.button')}
            </Button>
          </CardContent>
        </Card>
      </div>

      <ConfirmModal
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title={t('settings.deleteAccount.confirmTitle')}
        description={t('settings.deleteAccount.confirmDescription')}
        confirmLabel={t('settings.deleteAccount.confirmButton')}
        onConfirm={() => void handleDeleteConfirm()}
        variant='destructive'
      />
    </>
  );
};

// ─── Page ─────────────────────────────────────────────────────────────────────

const TAB_VALUES = new Set([
  'business',
  'notifications',
  'ai',
  'ai-credits',
  'account',
  'subscription',
  'payments',
  'invoicing',
  'referrals',
]);
const OWNER_ONLY_TABS = new Set(['ai-credits', 'referrals']);

const Settings = () => {
  const t = useT();
  const { auth } = useAuth();
  const { canViewPayments, canViewInvoices } = useAccess();
  // Referral and AI credits endpoints are owner only; employees would get 403.
  const isOwner = auth.userRole === 'owner';
  // Links like /settings?tab=referrals (dashboard card, sidebar) or ?tab=payments (Stripe return) open that tab.
  const [tab, setTab] = useState(() => {
    const requested = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('tab');
    return requested && TAB_VALUES.has(requested) ? requested : 'business';
  });

  useEffect(() => {
    const onOpen = (e: Event) => {
      const requested = (e as CustomEvent<string>).detail;
      if (TAB_VALUES.has(requested)) setTab(requested);
    };
    window.addEventListener(OPEN_SETTINGS_TAB_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SETTINGS_TAB_EVENT, onOpen);
  }, []);
  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-bold tracking-tight'>{t('settings.title')}</h1>
        <p className='text-muted-foreground'>{t('settings.subtitle')}</p>
      </div>

      <Tabs
        value={!isOwner && OWNER_ONLY_TABS.has(tab) ? 'business' : tab}
        onValueChange={setTab}
        className='space-y-6'
      >
        <TabsList className='flex h-auto w-full min-h-0 flex-nowrap justify-start gap-1 overflow-x-auto p-1 lg:w-fit'>
          <TabsTrigger value='business' className='shrink-0 gap-1.5 px-3'>
            <Building2 size={16} /> {t('settings.tabs.business')}
          </TabsTrigger>
          <TabsTrigger value='notifications' className='shrink-0 gap-1.5 px-3'>
            <Bell size={16} /> {t('settings.tabs.notifications')}
          </TabsTrigger>
          <TabsTrigger value='ai' className='shrink-0 gap-1.5 px-3'>
            <Sparkles size={16} /> {t('settings.tabs.ai')}
          </TabsTrigger>
          {isOwner && (
            <TabsTrigger value='ai-credits' className='shrink-0 gap-1.5 px-3'>
              <Coins size={16} /> {t('aiCredits.tab')}
            </TabsTrigger>
          )}
          <TabsTrigger value='account' className='shrink-0 gap-1.5 px-3'>
            <Shield size={16} /> {t('settings.tabs.account')}
          </TabsTrigger>
          <TabsTrigger value='subscription' className='shrink-0 gap-1.5 px-3'>
            <CreditCard size={16} /> {t('settings.tabs.subscription')}
          </TabsTrigger>
          {canViewPayments && (
            <TabsTrigger value='payments' className='shrink-0 gap-1.5 px-3'>
              <Wallet size={16} /> {t('settings.tabs.payments')}
            </TabsTrigger>
          )}
          {canViewInvoices && (
            <TabsTrigger value='invoicing' className='shrink-0 gap-1.5 px-3'>
              <Receipt size={16} /> {t('settings.tabs.invoicing')}
            </TabsTrigger>
          )}
          {isOwner && (
            <TabsTrigger value='referrals' className='shrink-0 gap-1.5 px-3'>
              <Gift size={16} /> {t('settings.tabs.referrals')}
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value='business'>
          <BusinessTab />
        </TabsContent>

        <TabsContent value='notifications'>
          <NotificationsTab />
        </TabsContent>

        <TabsContent value='ai'>
          <AiLearningTab />
        </TabsContent>

        {isOwner && (
          <TabsContent value='ai-credits'>
            <AiCreditsTab />
          </TabsContent>
        )}

        <TabsContent value='account'>
          <AccountTab />
        </TabsContent>

        <TabsContent value='subscription'>
          <SubscriptionTab />
        </TabsContent>

        {canViewPayments && (
          <TabsContent value='payments'>
            <OnlinePaymentsTab />
          </TabsContent>
        )}

        {canViewInvoices && (
          <TabsContent value='invoicing'>
            <InvoiceSetupTab />
          </TabsContent>
        )}

        {isOwner && (
          <TabsContent value='referrals'>
            <ReferralsTab />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};

export default Settings;
