'use client';

import type { PropsWithChildren } from 'react';
import { ThemeProvider } from 'next-themes';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { SubscriptionProvider } from '@/contexts/SubscriptionContext';
import { ClockProvider } from '@/contexts/ClockContext';
import { UiProvider } from '@/common/state/ui-context';
import { UpgradePlanProvider } from '@/common/state/upgrade-plan-context';
import { AppQueryProvider } from '@/common/providers/query-provider';
import { I18nProvider } from '@/i18n/I18nProvider';
import SubscriptionModals from '@/components/SubscriptionModals';
import AiCreditsExhaustedHandler from '@/components/ai-credits/AiCreditsExhaustedHandler';
import PlanLimitHandler from '@/components/plan-limits/PlanLimitHandler';
import ProcessingOverlay from '@/components/ProcessingOverlay';
import AppAccessEvents from '@/components/app-access/AppAccessEvents';

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <ThemeProvider attribute='class' defaultTheme='system' enableSystem disableTransitionOnChange>
      <AppQueryProvider>
        <I18nProvider>
          <TooltipProvider>
            <AuthProvider>
              <SubscriptionProvider>
                <ClockProvider>
                  <UiProvider>
                    <UpgradePlanProvider>
                      {children}
                      <SubscriptionModals />
                      <AiCreditsExhaustedHandler />
                      <PlanLimitHandler />
                      <AppAccessEvents />
                    </UpgradePlanProvider>
                    <Toaster closeButton />
                    <ProcessingOverlay />
                  </UiProvider>
                </ClockProvider>
              </SubscriptionProvider>
            </AuthProvider>
          </TooltipProvider>
        </I18nProvider>
      </AppQueryProvider>
    </ThemeProvider>
  );
}
