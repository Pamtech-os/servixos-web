'use client';

import type { PropsWithChildren } from 'react';
import { useAppAccess } from '@/hooks/queries/use-app-access';
import AppUnavailable from '@/components/app-access/AppUnavailable';

/** Replaces the app (sign-in included) with a notice while an admin has shut it down. */
export default function AppAvailabilityGate({ children }: PropsWithChildren) {
  const { available, notice } = useAppAccess();
  if (!available) return <AppUnavailable notice={notice} />;
  return children;
}
