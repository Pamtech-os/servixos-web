import type { ReactNode } from 'react';
import AppAvailabilityGate from '@/components/app-access/AppAvailabilityGate';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AppAvailabilityGate>{children}</AppAvailabilityGate>;
}
