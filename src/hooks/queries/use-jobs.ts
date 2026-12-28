'use client';

import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { jobs, type JobsQuery } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export function useJobs(query: JobsQuery = {}, options: { enabled?: boolean } = {}) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: ['jobs', businessId, query],
    queryFn: () => jobs.list(businessId, query),
    enabled: isReady && (options.enabled ?? true),
    placeholderData: keepPreviousData,
  });
}

export function useJob(id: string) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: ['jobs', businessId, id],
    queryFn: () => jobs.get(businessId, id),
    enabled: isReady && !!id,
  });
}

export const JOB_WORKFLOW_KEY = 'job-workflow';

export function useJobWorkflow(jobId: string | undefined) {
  const { businessId, isReady } = useBusinessAuth();

  return useQuery({
    queryKey: [JOB_WORKFLOW_KEY, businessId, jobId],
    queryFn: () => jobs.workflow(businessId, jobId!),
    enabled: isReady && !!jobId,
    staleTime: 0,
  });
}
