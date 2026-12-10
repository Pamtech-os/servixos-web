'use client';

import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { serviceRequests, type ServiceRequestsQuery } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export function useServiceRequests(query: ServiceRequestsQuery = {}) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: ['requests', businessId, query],
    queryFn: () => serviceRequests.list(businessId, query),
    enabled: isReady,
    placeholderData: keepPreviousData,
  });
}

export function useServiceRequest(id: string) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: ['requests', businessId, id],
    queryFn: () => serviceRequests.get(businessId, id),
    enabled: isReady && !!id,
  });
}

export function useRequestConversation(
  id: string,
  enabled = false,
  options?: { pollingInterval?: number }
) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: ['requests', businessId, id, 'conversation'],
    queryFn: () => serviceRequests.getConversation(businessId, id),
    enabled: isReady && !!id && enabled,
    refetchInterval: options?.pollingInterval ?? false,
    refetchIntervalInBackground: false,
  });
}

export function useRequestPriceEstimate(id: string) {
  const { businessId } = useBusinessAuth();

  return useQuery({
    queryKey: ['requests', businessId, id, 'price-estimate'],
    queryFn: () => serviceRequests.getPriceEstimate(businessId, id),
    enabled: false,
  });
}
