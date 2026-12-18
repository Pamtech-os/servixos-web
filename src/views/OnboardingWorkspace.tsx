'use client';

import type { TranslationKey } from '@/i18n/translate';
import { useT } from '@/i18n/I18nProvider';
import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Check,
  Clock,
  Globe,
  LayoutList,
  Loader2,
  LogOut,
  MessageSquare,
  Rocket,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import OnboardingChat from '@/components/onboarding/OnboardingChat';
import ProfilePanel, { SECTION_LABEL_KEYS } from '@/components/onboarding/ProfilePanel';
import ReferralCodeField, { REFERRAL_INPUT_ATTR } from '@/components/onboarding/ReferralCodeField';
import RegistrationCard from '@/components/onboarding/RegistrationCard';
import SetupOpening from '@/components/onboarding/SetupOpening';
import WebsitePreviewPanel from '@/components/onboarding/WebsitePreviewPanel';
import { useAuth } from '@/contexts/AuthContext';
import {
  ONBOARDING_PREVIEW_KEY,
  ONBOARDING_SESSION_KEY,
  ONBOARDING_STATUS_KEY,
  useOnboardingSession,
  useOnboardingStatus,
  useWebsitePreview,
} from '@/hooks/queries/use-onboarding';
import { useBusinessCategories } from '@/hooks/queries/use-business-categories';
import { useApproveSetup } from '@/hooks/mutations/use-onboarding';
import { useOnboardingChat } from '@/hooks/use-onboarding-chat';
import {
  REGISTRY_COUNTRIES,
  REQUIRED_SECTIONS,
  auth as authApi,
  type OnboardingStatus,
  type ProfileSectionKey,
  type StartingPoint,
} from '@/lib/api-client';
import { pathForOnboardingStep, pendingPin } from '@/lib/onboarding-route';
import { normalizeReferralCode, referralCodeStore } from '@/lib/referral-code-store';
import { HttpError, getApiErrorCode, getApiErrorDetails, getApiErrorMessage, getApiErrorEnglish } from '@/common/network/http-client';
import { websiteImportNote } from '@/lib/onboarding-chat-notes';
import { cn } from '@/lib/utils';
import servixLogo from '@/assets/servix-logo.png';

type MobileTab = 'chat' | 'profile' | 'website';
type SideTab = 'profile' | 'website';

const JOURNEYS: Record<StartingPoint, ProfileSectionKey[]> = {
  no_idea: ['person', 'opportunities', 'concept', 'brand', 'services'],
  has_idea: ['concept', 'brand', 'services'],
  existing_business: ['existingBusiness', 'concept', 'brand', 'services'],
};

const JOURNEY_LABELS: Record<StartingPoint, TranslationKey> = {
  no_idea: 'onboarding.journeyNoIdea',
  has_idea: 'onboarding.journeyHasIdea',
  existing_business: 'onboarding.journeyExisting',
};

const RegistrationBadge = ({ registration }: { registration: OnboardingStatus['businessRegistration'] }) => {
  const t = useT();
  if (!registration) return null;
  const { status, number, registeredName } = registration;
  const config = {
    verified: {
      icon: BadgeCheck,
      text: registeredName
        ? t('onboarding.regVerifiedName', { name: registeredName })
        : t('onboarding.regVerified', { number }),
      className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
    },
    pending: {
      icon: Clock,
      text: t('onboarding.regChecking', { number }),
      className: 'border-border bg-muted text-muted-foreground',
    },
    not_found: {
      icon: ShieldAlert,
      text: t('onboarding.regNotFound', { number }),
      className: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
    },
    // The registry couldn't be reached: treat as unverified, not as an error.
    unavailable: {
      icon: Clock,
      text: t('onboarding.regUnverified', { number }),
      className: 'border-border bg-muted text-muted-foreground',
    },
  }[status];
  const Icon = config.icon;

  return (
    <span
      className={cn(
        'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs md:inline-flex',
        config.className
      )}
    >
      <Icon className='h-3.5 w-3.5' />
      {config.text}
    </span>
  );
};

const OnboardingWorkspace = () => {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { auth, isHydrated, setSession, completeVerification, logout } = useAuth();

  const isOnboardingSession = isHydrated && auth.isLoggedIn && !auth.user?.businessId;
  const statusQuery = useOnboardingStatus({ refetchWhilePending: true });
  const canUseWorkspace = isOnboardingSession && statusQuery.data?.nextStep === 'business_discovery';
  const sessionQuery = useOnboardingSession(canUseWorkspace);
  const previewQuery = useWebsitePreview(canUseWorkspace);
  const chat = useOnboardingChat();
  const approveMutation = useApproveSetup();
  const { data: categories = [] } = useBusinessCategories();

  const [mobileTab, setMobileTab] = useState<MobileTab>('chat');
  const [sideTab, setSideTab] = useState<SideTab>('profile');
  const [highlighted, setHighlighted] = useState<ReadonlySet<ProfileSectionKey>>(new Set());
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [category, setCategory] = useState('');
  // Prefilled from a /signup?ref= link; the store keeps edits across reloads of this tab.
  const [referralCode, setReferralCode] = useState(referralCodeStore.get);
  const [checkedReferralCode, setCheckedReferralCode] = useState(() =>
    normalizeReferralCode(referralCodeStore.get())
  );
  const [referralError, setReferralError] = useState<string>();

  // Guard: only an onboarding session at the discovery step belongs here.
  useEffect(() => {
    if (!isHydrated) return;
    if (!auth.isLoggedIn) {
      router.replace('/login');
      return;
    }
    if (auth.user?.businessId) {
      router.replace(auth.isPinVerified ? '/dashboard' : '/pin');
      return;
    }
    const nextStep = statusQuery.data?.nextStep;
    if (nextStep && nextStep !== 'business_discovery') {
      router.replace(pathForOnboardingStep(nextStep));
    }
  }, [isHydrated, auth.isLoggedIn, auth.user?.businessId, auth.isPinVerified, statusQuery.data?.nextStep, router]);

  const session = sessionQuery.data;
  const profile = useMemo(() => session?.profile ?? {}, [session?.profile]);
  const missingRequired = REQUIRED_SECTIONS.filter((key) => profile[key]?.status !== 'approved');
  const canLaunch = missingRequired.length === 0;
  const canGeneratePreview = Boolean(profile.concept && profile.brand);

  // Clear a highlight as soon as that section gets approved.
  useEffect(() => {
    setHighlighted((prev) => {
      const next = new Set([...prev].filter((key) => profile[key]?.status !== 'approved'));
      return next.size === prev.size ? prev : next;
    });
  }, [profile]);

  const journey = session?.startingPoint ? JOURNEYS[session.startingPoint] : null;

  // Report a website import to the assistant once, when polling first sees it leave `pending`.
  const websiteImport = session?.websiteImport;
  const lastImportStatusRef = useRef(websiteImport?.status);
  const { sendAction } = chat;
  useEffect(() => {
    const previous = lastImportStatusRef.current;
    lastImportStatusRef.current = websiteImport?.status;
    if (previous === 'pending' && websiteImport && websiteImport.status !== 'pending') {
      sendAction({ type: 'website_import' }, websiteImportNote(websiteImport, t));
    }
  }, [websiteImport, sendAction, t]);

  const focusSections = (sections: ProfileSectionKey[]) => {
    setHighlighted(new Set(sections));
    setSideTab('profile');
    setMobileTab('profile');
    requestAnimationFrame(() =>
      document
        .getElementById(`profile-section-${sections[0]}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    );
  };

  const changeReferralCode = (value: string) => {
    setReferralCode(value);
    setReferralError(undefined);
    referralCodeStore.set(normalizeReferralCode(value));
  };

  const showReferralError = (message: string) => {
    setReferralError(message);
    setSideTab('profile');
    setMobileTab('profile');
    // The panel renders once per breakpoint; focus the copy that's on screen.
    requestAnimationFrame(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>(`[${REFERRAL_INPUT_ATTR}]`);
      const visible = Array.from(inputs).find((input) => input.offsetParent !== null);
      visible?.focus();
      visible?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const finishOnboarding = async () => {
    queryClient.removeQueries({ queryKey: [ONBOARDING_SESSION_KEY] });
    queryClient.removeQueries({ queryKey: [ONBOARDING_PREVIEW_KEY] });
    queryClient.removeQueries({ queryKey: [ONBOARDING_STATUS_KEY] });

    // Verify the PIN chosen at signup silently; otherwise ask for it.
    const pin = pendingPin.take();
    if (pin) {
      try {
        await authApi.verifyPin(pin);
        completeVerification();
        router.replace('/dashboard');
        return;
      } catch {
        // fall through to manual PIN entry
      }
    }
    router.replace('/pin');
  };

  const handleLaunch = async (businessCategory?: string) => {
    if (!canLaunch) {
      focusSections(missingRequired);
      return;
    }
    try {
      const code = normalizeReferralCode(referralCode);
      const newSession = await approveMutation.mutateAsync({
        businessCategory,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        ...(code && { referralCode: code }),
      });
      referralCodeStore.clear();
      setCategoryPickerOpen(false);
      setSession(newSession);
      toast.success(t('onboarding.welcome'), { description: t('onboarding.welcomeBody') });
      await finishOnboarding();
    } catch (err) {
      if (getApiErrorCode(err) === 'SETUP_NOT_APPROVED') {
        const missing =
          getApiErrorDetails<{ missingSections?: ProfileSectionKey[] }>(err)?.missingSections ??
          missingRequired;
        toast.error(t('onboarding.almostThere'), {
          description: t('onboarding.pleaseApprove', {
            sections: missing.map((k) => t(SECTION_LABEL_KEYS[k])).join(', '),
          }),
        });
        focusSections(missing);
        return;
      }
      if (err instanceof HttpError && err.status === 409) {
        // The business already exists; a fresh sign-in returns the full session.
        toast.info(t('onboarding.alreadySetUp'), { description: t('onboarding.signInAgain') });
        logout();
        router.replace('/login');
        return;
      }
      const message = getApiErrorMessage(err);
      if (err instanceof HttpError && err.status === 400 && /referral/i.test(getApiErrorEnglish(err))) {
        setCategoryPickerOpen(false);
        showReferralError(message);
        return;
      }
      if (err instanceof HttpError && err.status === 400 && /categor/i.test(getApiErrorEnglish(err))) {
        setCategoryPickerOpen(true);
        return;
      }
      if (err instanceof HttpError && err.status === 400 && /\bpin\b/i.test(getApiErrorEnglish(err))) {
        toast.error(t('onboarding.pinFirst'));
        router.replace('/signup');
        return;
      }
      toast.error(message);
    }
  };

  if (!canUseWorkspace || sessionQuery.isLoading) {
    return (
      <div className='flex min-h-dvh items-center justify-center bg-background'>
        {sessionQuery.isError ? (
          <div className='space-y-3 text-center'>
            <p className='text-sm text-muted-foreground'>{getApiErrorMessage(sessionQuery.error)}</p>
            <Button variant='outline' onClick={() => void sessionQuery.refetch()}>
              {t('onboarding.tryAgain')}
            </Button>
          </div>
        ) : (
          <Loader2 className='h-6 w-6 animate-spin text-primary' />
        )}
      </div>
    );
  }

  const status = statusQuery.data;
  const showRegistration =
    session?.startingPoint === 'existing_business' &&
    !!status &&
    REGISTRY_COUNTRIES.includes(status.country);
  const profilePanel = (breakpoint: 'desktop' | 'mobile') => (
    <div className='space-y-4'>
      <ReferralCodeField
        id={`referral-code-${breakpoint}`}
        value={referralCode}
        onChange={changeReferralCode}
        checkedCode={checkedReferralCode}
        onCommit={() => setCheckedReferralCode(normalizeReferralCode(referralCode))}
        submitError={referralError}
        disabled={approveMutation.isPending}
      />
      {showRegistration && (
        <RegistrationCard
          country={status.country}
          registration={status.businessRegistration}
          onAction={chat.sendAction}
        />
      )}
      <ProfilePanel
        profile={profile}
        highlighted={highlighted}
        provenance={session?.websiteImport?.provenance}
        onAction={chat.sendAction}
      />
    </div>
  );
  const websitePanel = (
    <WebsitePreviewPanel
      preview={previewQuery.data}
      isLoading={previewQuery.isLoading}
      canGenerate={canGeneratePreview}
      onAction={chat.sendAction}
    />
  );
  const chatPanel = (
    <OnboardingChat
      emptyState={
        <SetupOpening
          firstName={auth.user?.firstName}
          session={session}
          onSend={(message) => void chat.send(message)}
          onAction={chat.sendAction}
        />
      }
      messages={session?.messages ?? []}
      streamingText={chat.streamingText}
      isStreaming={chat.isStreaming}
      error={chat.error}
      onSend={(message) => void chat.send(message)}
      onStop={chat.stop}
    />
  );

  const tabButton = (active: boolean) =>
    cn(
      'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
      active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
    );

  return (
    <div className='flex h-dvh flex-col bg-background'>
      {/* Header */}
      <header className='flex items-center gap-3 border-b border-border px-4 py-3'>
        <Image src={servixLogo} alt='Servix OS' width={32} height={32} className='h-8 w-8' />
        <div className='min-w-0 flex-1'>
          <p className='truncate font-display text-sm font-semibold sm:text-base'>
            {t('onboarding.title')}
          </p>
          <p className='truncate text-xs text-muted-foreground'>
            {session?.startingPoint
              ? t(JOURNEY_LABELS[session.startingPoint])
              : t('onboarding.stepOf')}
          </p>
        </div>

        {journey && (
          <ol className='hidden items-center gap-1 xl:flex'>
            {journey.map((key, i) => {
              const status = profile[key]?.status;
              return (
                <li key={key} className='flex items-center gap-1'>
                  <span
                    className={cn(
                      'flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]',
                      status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : status
                          ? 'bg-primary/15 text-primary'
                          : 'bg-muted text-muted-foreground'
                    )}
                  >
                    {status === 'approved' && <Check className='h-3 w-3' />}
                    {t(SECTION_LABEL_KEYS[key])}
                  </span>
                  {i < journey.length - 1 && <span className='h-px w-2 bg-border' />}
                </li>
              );
            })}
          </ol>
        )}

        <RegistrationBadge registration={statusQuery.data?.businessRegistration ?? null} />

        <Button
          onClick={() => void handleLaunch()}
          disabled={approveMutation.isPending}
          className={cn('shrink-0', canLaunch && 'gradient-bg text-primary-foreground')}
          variant={canLaunch ? 'default' : 'outline'}
          title={canLaunch ? undefined : t('onboarding.approveFirst')}
        >
          {approveMutation.isPending ? (
            <Loader2 className='h-4 w-4 animate-spin' />
          ) : (
            <Rocket className='h-4 w-4' />
          )}
          <span className='hidden sm:inline'>{t('onboarding.launch')}</span>
          <span className='sm:hidden'>{t('onboarding.launchShort')}</span>
        </Button>
        <Button variant='ghost' size='icon' onClick={logout} aria-label={t('onboarding.signOut')}>
          <LogOut className='h-4 w-4' />
        </Button>
      </header>

      {/* Mobile tabs */}
      <div className='flex gap-1 border-b border-border bg-muted/40 p-1 lg:hidden'>
        <button type='button' className={tabButton(mobileTab === 'chat')} onClick={() => setMobileTab('chat')}>
          <MessageSquare className='h-3.5 w-3.5' /> {t('onboarding.tabChat')}
        </button>
        <button type='button' className={tabButton(mobileTab === 'profile')} onClick={() => setMobileTab('profile')}>
          <LayoutList className='h-3.5 w-3.5' /> {t('onboarding.tabProfile')}
          {missingRequired.length > 0 && (
            <span className='rounded-full bg-amber-500/20 px-1.5 text-[10px] text-amber-500'>
              {missingRequired.length}
            </span>
          )}
        </button>
        <button type='button' className={tabButton(mobileTab === 'website')} onClick={() => setMobileTab('website')}>
          <Globe className='h-3.5 w-3.5' /> {t('onboarding.tabWebsite')}
        </button>
      </div>

      <div className='grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]'>
        <section
          className={cn(
            'min-h-0 border-border lg:flex lg:flex-col lg:border-e',
            mobileTab === 'chat' ? 'flex flex-col' : 'hidden'
          )}
        >
          {chatPanel}
        </section>

        <section
          className={cn('min-h-0 flex-col lg:flex', mobileTab === 'chat' ? 'hidden' : 'flex')}
        >
          <div className='hidden gap-1 border-b border-border bg-muted/40 p-1 lg:flex'>
            <button type='button' className={tabButton(sideTab === 'profile')} onClick={() => setSideTab('profile')}>
              <LayoutList className='h-3.5 w-3.5' /> {t('onboarding.businessProfile')}
              {missingRequired.length > 0 && (
                <span className='rounded-full bg-amber-500/20 px-1.5 text-[10px] text-amber-500'>
                  {t('onboarding.toApprove', { count: missingRequired.length })}
                </span>
              )}
            </button>
            <button type='button' className={tabButton(sideTab === 'website')} onClick={() => setSideTab('website')}>
              <Globe className='h-3.5 w-3.5' /> {t('onboarding.websitePreview')}
            </button>
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto p-4'>
            {/* Desktop follows sideTab, mobile follows mobileTab. */}
            <div className='hidden lg:block'>{sideTab === 'profile' ? profilePanel('desktop') : websitePanel}</div>
            <div className='lg:hidden'>{mobileTab === 'website' ? websitePanel : profilePanel('mobile')}</div>
          </div>
        </section>
      </div>

      <Dialog open={categoryPickerOpen} onOpenChange={setCategoryPickerOpen}>
        <DialogContent className='sm:max-w-md'>
          <DialogTitle>{t('onboarding.pickCategory')}</DialogTitle>
          <DialogDescription>
            {t('onboarding.pickCategoryBody')}
          </DialogDescription>
          <div className='space-y-2'>
            <Label htmlFor='business-category'>{t('onboarding.category')}</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id='business-category'>
                <SelectValue placeholder={t('onboarding.selectCategory')} />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c._id} value={c._id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            onClick={() => void handleLaunch(category)}
            disabled={!category || approveMutation.isPending}
            className='gradient-bg text-primary-foreground'
          >
            {approveMutation.isPending && <Loader2 className='h-4 w-4 animate-spin' />}
            {t('onboarding.launch')}
          </Button>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default OnboardingWorkspace;
