'use client';

import type { PropsWithChildren } from 'react';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import AppSidebar from '@/components/AppSidebar';
import AppHeader from '@/components/AppHeader';
import AISuggestionsPanel from '@/components/AISuggestionsPanel';
import ClockInGate from '@/components/ClockInGate';
import PasswordReminderDialog from '@/components/password/PasswordReminderDialog';
import PasswordUpdateGate from '@/components/password/PasswordUpdateGate';
import LearnMoreDrawer from '@/components/learning/LearnMoreDrawer';
import NotificationPopups from '@/components/notifications/NotificationPopups';
import ConnectStripeBanner from '@/components/ConnectStripeBanner';
import NewBusinessBanner from '@/components/NewBusinessBanner';
import TwoFactorBanner from '@/components/two-factor/TwoFactorBanner';
import ActiveCallBanner from '@/components/calls/ActiveCallBanner';
import TrialingBanner from '@/components/TrialingBanner';
import TrialPaymentStep from '@/components/onboarding/TrialPaymentStep';
import StandaloneSecurityShell from '@/components/two-factor/StandaloneSecurityShell';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useSubscription } from '@/contexts/SubscriptionContext';
import { useClock } from '@/contexts/ClockContext';
import { useAccess } from '@/hooks/permissions/use-access';
import { ME_KEY, useMe } from '@/hooks/queries/use-me';
import { useQueryClient } from '@tanstack/react-query';
import { useI18n } from '@/i18n/I18nProvider';
import { useUiState } from '@/common/state/ui-context';
import { cn } from '@/lib/utils';
import { apiEvents } from '@/lib/api-events';
import { onboarding } from '@/lib/api-client';
import { pathForOnboardingStep } from '@/lib/onboarding-route';
import { moduleForRoute, requiredAccessFor } from '@/lib/route-access';
import { useAppAccess } from '@/hooks/queries/use-app-access';
import AppUnavailable from '@/components/app-access/AppUnavailable';
import ModuleUnavailable from '@/components/app-access/ModuleUnavailable';
import AccessDenied from '@/components/AccessDenied';

function AppLayoutSkeleton() {
  return (
    <div className='min-h-screen bg-background'>
      {/* Sidebar placeholder */}
      <div className='fixed inset-y-0 start-0 hidden w-60 border-e bg-card md:block'>
        <div className='flex h-14 items-center border-b px-4'>
          <Skeleton className='h-6 w-32' />
        </div>
        <div className='space-y-1 p-3'>
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className='h-9 rounded-md' />
          ))}
        </div>
      </div>
      {/* Header placeholder */}
      <div className='fixed start-0 end-0 top-0 z-40 flex h-14 items-center border-b bg-card px-4 md:start-60'>
        <Skeleton className='h-5 w-40' />
        <div className='ms-auto flex items-center gap-2'>
          <Skeleton className='h-8 w-8 rounded-full' />
        </div>
      </div>
      {/* Content placeholder */}
      <div className='pt-14 md:ms-60'>
        <div className='mx-auto w-full max-w-7xl space-y-6 p-3 sm:p-4 md:p-6 lg:p-8'>
          <div className='space-y-2'>
            <Skeleton className='h-8 w-48' />
            <Skeleton className='h-4 w-72' />
          </div>
          <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4'>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className='h-32 rounded-xl' />
            ))}
          </div>
          <Skeleton className='h-64 rounded-xl' />
        </div>
      </div>
    </div>
  );
}

const AppLayout = ({ children }: PropsWithChildren) => {
  const { auth, isHydrated } = useAuth();
  const { isAiSuggestionsOpen } = useUiState();
  const { sub, isLoading: isSubscriptionLoading } = useSubscription();
  const { isClockInRequired } = useClock();
  const access = useAccess();
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const { setLanguage } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const isAIAdvisorRoute = pathname === '/ai-advisor';
  // A page the role doesn't include is refused even when its address is typed in: the data and
  // its actions are never mounted. Nothing shows until access is known, so nothing flashes.
  const requiredAccess = requiredAccessFor(pathname ?? '');
  const isPageAllowed =
    !requiredAccess || (!access.isResolving && access[requiredAccess] === true);
  const appAccess = useAppAccess();
  const routeModule = moduleForRoute(pathname ?? '');
  const isModuleOff = !!routeModule && !appAccess.isModuleOn(routeModule);
  const isSecurityRoute = pathname === '/security';
  const [isRouteLoading, setIsRouteLoading] = useState(false);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    if (!auth.isLoggedIn) {
      router.replace('/login');
      return;
    }
    if (auth.user?.mustChangePassword) {
      router.replace('/complete-setup');
      return;
    }
    // Onboarding session: the owner has no business yet.
    if (!auth.user?.businessId) {
      router.replace('/onboarding');
      return;
    }
    if (!auth.isPinVerified) {
      router.replace('/pin');
    }
  }, [
    auth.isLoggedIn,
    auth.isPinVerified,
    auth.user?.mustChangePassword,
    auth.user?.businessId,
    isHydrated,
    router,
  ]);

  // A route refused for an expired password: re-read /me so the gate shows
  useEffect(
    () =>
      apiEvents.on('PASSWORD_EXPIRED', () => {
        void queryClient.invalidateQueries({ queryKey: [ME_KEY] });
      }),
    [queryClient]
  );

  // The account's saved language wins over this device's last one
  const accountLanguage = me?.language;
  useEffect(() => {
    if (accountLanguage) setLanguage(accountLanguage);
  }, [accountLanguage, setLanguage]);

  useEffect(
    () =>
      apiEvents.on('ONBOARDING_INCOMPLETE', () => {
        onboarding
          .status()
          .then((status) => router.replace(pathForOnboardingStep(status.nextStep)))
          .catch(() => router.replace('/onboarding'));
      }),
    [router]
  );

  // AI Advisor requires the Pro plan — bounce anyone who lands here directly
  // (e.g. a bookmarked or typed URL) straight to the upgrade flow.
  useEffect(() => {
    if (!isHydrated || access.isResolving) return;
    // A switched-off module shows its own notice; the upgrade page would not help.
    if (isAIAdvisorRoute && !access.canViewAiAdvisor && !isModuleOff) {
      // Staff can't upgrade, so the Subscription tab is a dead end for them.
      router.replace(access.isOwner ? '/settings?tab=subscription' : '/dashboard');
    }
  }, [
    isHydrated,
    access.isResolving,
    access.canViewAiAdvisor,
    access.isOwner,
    isAIAdvisorRoute,
    isModuleOff,
    router,
  ]);

  useEffect(() => {
    setIsRouteLoading(false);
  }, [pathname]);

  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      const link = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!link) return;
      if (link.target && link.target !== '_self') return;

      const href = link.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }

      const destination = new URL(link.href, window.location.href);
      if (destination.origin !== window.location.origin) return;

      const nextPath = `${destination.pathname}${destination.search}${destination.hash}`;
      const currentPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextPath === currentPath) return;

      setIsRouteLoading(true);
    };

    document.addEventListener('click', handleDocumentClick, true);
    return () => document.removeEventListener('click', handleDocumentClick, true);
  }, []);

  useEffect(() => {
    if (!isRouteLoading) return;
    const timeout = window.setTimeout(() => setIsRouteLoading(false), 10000);
    return () => window.clearTimeout(timeout);
  }, [isRouteLoading]);

  // An admin shut the web app down: nothing else is reachable, and nobody is signed out.
  if (!appAccess.available) {
    return <AppUnavailable notice={appAccess.notice} />;
  }

  if (
    !isHydrated ||
    !auth.isLoggedIn ||
    !auth.isPinVerified ||
    auth.user?.mustChangePassword ||
    !auth.user?.businessId
  ) {
    return <AppLayoutSkeleton />;
  }

  // Wait for /me before mounting pages, so a business that still needs its payment
  // step doesn't fire a burst of requests that would all be refused.
  if (isSubscriptionLoading) {
    return <AppLayoutSkeleton />;
  }

  // Ahead of every other gate: the API refuses all business routes until it changes
  if (me?.passwordAge.status === 'expired') {
    return <PasswordUpdateGate />;
  }

  const isGated = sub?.status === 'incomplete' || isClockInRequired;

  // Security stays reachable past the payment and clock-in gates.
  if (isGated && isSecurityRoute) {
    return <StandaloneSecurityShell>{children}</StandaloneSecurityShell>;
  }

  if (sub?.status === 'incomplete') {
    return <TrialPaymentStep />;
  }

  // Unmount the pages too: every business route refuses a clocked-out employee.
  if (isClockInRequired) {
    return <ClockInGate />;
  }

  if (isAIAdvisorRoute && !isModuleOff && (access.isResolving || !access.canViewAiAdvisor)) {
    return <AppLayoutSkeleton />;
  }

  return (
    <div
      className={
        isAIAdvisorRoute ? 'h-dvh overflow-hidden bg-background' : 'min-h-screen bg-background'
      }
    >
      <div
        aria-hidden='true'
        className={`pointer-events-none fixed start-0 end-0 top-0 z-[90] h-1 overflow-hidden transition-opacity duration-200 ${
          isRouteLoading ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className='route-progress-indicator h-full w-1/3 bg-gradient-to-r from-primary via-secondary to-accent' />
      </div>
      <AppSidebar />
      <PasswordReminderDialog />
      <div className='md:ms-60'>
        {isAIAdvisorRoute ? (
          <div className='flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden pt-14 md:h-dvh md:pt-0'>
            <AppHeader />
            <ConnectStripeBanner />
            <NewBusinessBanner />
            <TwoFactorBanner />
            <ActiveCallBanner />
            {sub?.status === 'trialing' && sub.trialEndsAt && (
              <TrialingBanner
                trialEndsAt={sub.trialEndsAt}
                planName={sub.plan}
                hasPaymentMethod={sub.hasPaymentMethod}
              />
            )}
            <main className='flex-1 overflow-hidden'>
              <div
                className={cn(
                  'mx-auto h-full min-h-0 w-full max-w-7xl p-3 sm:p-4 md:p-6 lg:p-8',
                  isAiSuggestionsOpen && 'xl:pe-[420px] 2xl:pe-[440px]'
                )}
              >
                {children}
              </div>
            </main>
          </div>
        ) : (
          <div className='pt-14 md:pt-0'>
            <AppHeader />
            <ConnectStripeBanner />
            <NewBusinessBanner />
            <TwoFactorBanner />
            <ActiveCallBanner />
            {sub?.status === 'trialing' && sub.trialEndsAt && (
              <TrialingBanner
                trialEndsAt={sub.trialEndsAt}
                planName={sub.plan}
                hasPaymentMethod={sub.hasPaymentMethod}
              />
            )}
            <main>
              <div
                className={cn(
                  'mx-auto w-full max-w-7xl p-3 sm:p-4 md:p-6 lg:p-8',
                  isAiSuggestionsOpen && 'xl:pe-[420px] 2xl:pe-[440px]'
                )}
              >
                {isModuleOff ? (
                  <ModuleUnavailable />
                ) : isPageAllowed ? (
                  children
                ) : access.isResolving ? (
                  <Skeleton className='h-64 w-full' />
                ) : (
                  <AccessDenied />
                )}
              </div>
            </main>
          </div>
        )}
      </div>
      <AISuggestionsPanel />
      <LearnMoreDrawer />
      <NotificationPopups />
    </div>
  );
};

export default AppLayout;
