'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  type BusinessProfile,
  type BusinessSubscription,
  type PayNowData,
  type SubscriptionStatus,
  subscription as subscriptionApi,
} from '@/lib/api-client';
import { useAuth } from '@/contexts/AuthContext';
import { SUBSCRIPTION_ME_KEY, SUBSCRIPTION_TRANSACTIONS_KEY } from '@/hooks/queries/use-subscription';
import { toast } from '@/components/ui/sonner';
import { getApiErrorMessage } from '@/common/network/http-client';
import { apiEvents } from '@/lib/api-events';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SubscriptionContextType {
  profile: BusinessProfile | null;
  sub: BusinessSubscription | null;
  isLoading: boolean;
  refreshSubscription: () => Promise<BusinessProfile | undefined>;
  /** Call after the upgrade API returns: shows "Processing…" and polls /me until the plan changes. */
  pollUntilPlanUpdated: (plan: { slug: string; name: string }) => void;
  /** The plan an upgrade is waiting on (Stripe webhook not processed yet); null otherwise. */
  pendingPlan: { slug: string; name: string } | null;
  triggerPayNow: (paymentMethodId?: string) => void;
  payNowData: PayNowData | null;
  payNowPaymentMethodId: string | null;
  isPaymentModalOpen: boolean;
  setIsPaymentModalOpen: (open: boolean) => void;
  isWelcomeModalOpen: boolean;
  setIsWelcomeModalOpen: (open: boolean) => void;
  onPaymentSuccess: () => void;
}

// ─── Context ──────────────────────────────────────────────────────────────────

const SubscriptionContext = createContext<SubscriptionContextType | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

type PollingTarget =
  | { type: 'plan'; slug: string; name: string }
  | { type: 'active' };

// The webhook usually lands within a couple of seconds; stop polling after this so a lost one can't poll forever.
const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 30_000;
const PLAN_CHANGE_TOAST_ID = 'plan-change';

export function SubscriptionProvider({ children }: PropsWithChildren) {
  const { auth } = useAuth();
  const businessId = auth.user?.businessId ?? '';
  const queryClient = useQueryClient();

  const [pollingTarget, setPollingTarget] = useState<PollingTarget | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [payNowData, setPayNowData] = useState<PayNowData | null>(null);
  const [payNowPaymentMethodId, setPayNowPaymentMethodId] = useState<string | null>(null);
  const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);

  const prevStatusRef = useRef<SubscriptionStatus | null>(null);

  const { data, isLoading, refetch } = useQuery({
    queryKey: [SUBSCRIPTION_ME_KEY, businessId],
    queryFn: () => subscriptionApi.me(businessId),
    enabled: !!businessId && auth.isPinVerified,
    staleTime: 30_000,
    refetchInterval: pollingTarget ? POLL_INTERVAL_MS : false,
  });

  const profile = data ?? null;

  // A business route refusing with PAYMENT_METHOD_REQUIRED means /me is stale: reload it so
  // the blocking payment step (shown while status is `incomplete`) opens wherever the user is.
  useEffect(
    () => apiEvents.on('PAYMENT_METHOD_REQUIRED', () => void refetch()),
    [refetch]
  );

  const refreshBillingHistory = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [SUBSCRIPTION_TRANSACTIONS_KEY, businessId] });
  }, [queryClient, businessId]);

  // Stop polling once /me shows the target; refresh billing history, which the webhook also writes.
  useEffect(() => {
    if (!pollingTarget || !profile) return;
    const { plan, status } = profile.subscription;

    if (pollingTarget.type === 'plan' && plan === pollingTarget.slug) {
      setPollingTarget(null);
      refreshBillingHistory();
      toast.success(`You're now on ${pollingTarget.name}`, {
        id: PLAN_CHANGE_TOAST_ID,
        description: 'Your new features are ready to use.',
      });
    } else if (pollingTarget.type === 'active' && status === 'active') {
      setPollingTarget(null);
      refreshBillingHistory();
    }
  }, [pollingTarget, profile, refreshBillingHistory]);

  // Give up after POLL_TIMEOUT_MS. Resets whenever a new target starts.
  useEffect(() => {
    if (!pollingTarget) return;
    const timer = setTimeout(() => {
      setPollingTarget(null);
      refreshBillingHistory();
      if (pollingTarget.type === 'plan') {
        toast.info(`Your upgrade to ${pollingTarget.name} is still processing`, {
          id: PLAN_CHANGE_TOAST_ID,
          description: 'Confirming the payment is taking longer than usual. Refresh in a minute to see it.',
          duration: 10_000,
        });
      }
    }, POLL_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [pollingTarget, refreshBillingHistory]);

  // Show welcome modal on trialing→active transition
  useEffect(() => {
    if (!profile) return;
    const curr = profile.subscription.status;
    const prev = prevStatusRef.current;
    if (curr === 'active' && prev !== null && prev !== 'active') {
      setIsWelcomeModalOpen(true);
    }
    prevStatusRef.current = curr;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.subscription.status]);

  const refreshSubscription = useCallback(async (): Promise<BusinessProfile | undefined> => {
    const result = await refetch();
    return result.data;
  }, [refetch]);

  const pollUntilPlanUpdated = useCallback(({ slug, name }: { slug: string; name: string }) => {
    toast.loading(`Processing your upgrade to ${name}…`, {
      id: PLAN_CHANGE_TOAST_ID,
      description: 'Confirming your payment. This usually takes a few seconds.',
    });
    setPollingTarget({ type: 'plan', slug, name });
  }, []);

  const pendingPlan = useMemo(
    () =>
      pollingTarget?.type === 'plan' ? { slug: pollingTarget.slug, name: pollingTarget.name } : null,
    [pollingTarget]
  );

  const pollUntilActive = useCallback(() => {
    setPollingTarget({ type: 'active' });
  }, []);

  const triggerPayNow = useCallback(async (paymentMethodId?: string) => {
    if (!businessId) return;
    try {
      const data = await subscriptionApi.payNow(businessId);
      setPayNowData(data);
      setPayNowPaymentMethodId(paymentMethodId ?? null);
      setIsPaymentModalOpen(true);
    } catch (err) {
      toast.error('Payment failed', { description: getApiErrorMessage(err) });
    }
  }, [businessId]);

  const onPaymentSuccess = useCallback(() => {
    setIsPaymentModalOpen(false);
    setPayNowData(null);
    setPayNowPaymentMethodId(null);
    pollUntilActive();
  }, [pollUntilActive]);

  const value = useMemo<SubscriptionContextType>(
    () => ({
      profile,
      sub: profile?.subscription ?? null,
      isLoading,
      refreshSubscription,
      pollUntilPlanUpdated,
      pendingPlan,
      triggerPayNow,
      payNowData,
      payNowPaymentMethodId,
      isPaymentModalOpen,
      setIsPaymentModalOpen,
      isWelcomeModalOpen,
      setIsWelcomeModalOpen,
      onPaymentSuccess,
    }),
    [
      profile,
      isLoading,
      refreshSubscription,
      pollUntilPlanUpdated,
      pendingPlan,
      triggerPayNow,
      payNowData,
      payNowPaymentMethodId,
      isPaymentModalOpen,
      isWelcomeModalOpen,
      onPaymentSuccess,
    ]
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useSubscription() {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error('useSubscription must be used within SubscriptionProvider');
  return ctx;
}
