'use client';

import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { contracts, type ContractsQuery } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { useCan } from '@/hooks/permissions/use-can';

export function useContracts(query: ContractsQuery = {}) {
  const { businessId, isReady: authReady } = useBusinessAuth();
  // Contracts are refused without contracts.view, so the query isn't sent.
  const canView = useCan('contracts.view');
  const isReady = authReady && canView;

  return useQuery({
    queryKey: ['contracts', businessId, query],
    queryFn: () => contracts.list(businessId, query),
    enabled: isReady,
    placeholderData: keepPreviousData,
  });
}

export function useContract(id: string) {
  const { businessId, isReady: authReady } = useBusinessAuth();
  // Contracts are refused without contracts.view, so the query isn't sent.
  const canView = useCan('contracts.view');
  const isReady = authReady && canView;

  return useQuery({
    queryKey: ['contracts', businessId, id],
    queryFn: () => contracts.get(businessId, id),
    enabled: isReady && !!id,
  });
}

export function useContractByJob(jobId: string | undefined, clientId: string | undefined) {
  const { businessId, isReady: authReady } = useBusinessAuth();
  // Contracts are refused without contracts.view, so the query isn't sent.
  const canView = useCan('contracts.view');
  const isReady = authReady && canView;

  return useQuery({
    queryKey: ['contracts', businessId, 'byJob', jobId],
    queryFn: async () => {
      // Asked by job id: paging the client's contracts could miss this job's.
      const result = await contracts.list(businessId, { clientId: clientId!, jobId: jobId! });
      // A redraft leaves the cancelled contract behind: the live one wins. O(n).
      const forJob = result.data.filter((c) => c.jobId === jobId);
      return forJob.find((c) => c.status !== 'cancelled') ?? forJob[0] ?? null;
    },
    enabled: isReady && !!jobId && !!clientId,
    staleTime: 30_000,
    // Poll every 30s while awaiting client signature
    refetchInterval: (query) => (query.state.data?.status === 'sent' ? 30_000 : false),
  });
}
