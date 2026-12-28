'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  contracts,
  jobs,
  type SignContractInput,
  type UpdateContractInput,
} from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { AI_SUGGESTIONS_KEY } from '@/hooks/queries/use-ai-suggestions';
import { JOB_WORKFLOW_KEY } from '@/hooks/queries/use-jobs';

/**
 * Drafts the job's contract in full (POST /jobs/:id/contract/generate), the same draft a
 * redraft makes, so the owner reviews the whole contract before sending it.
 */
export function useGenerateContract() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'contract' },
    mutationFn: (jobId: string) => jobs.generateContract(businessId, jobId),
    onSuccess: (_data, jobId) => {
      void queryClient.invalidateQueries({ queryKey: ['contracts', businessId] });
      void queryClient.invalidateQueries({ queryKey: [JOB_WORKFLOW_KEY, businessId, jobId] });
      void queryClient.invalidateQueries({ queryKey: [AI_SUGGESTIONS_KEY, businessId] });
    },
  });
}

export function useUpdateContract() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateContractInput }) =>
      contracts.update(businessId, id, input),
    onSuccess: (contract) => {
      void queryClient.invalidateQueries({ queryKey: ['contracts', businessId] });
      // The deposit percent and status feed the job's workflow.
      void queryClient.invalidateQueries({
        queryKey: [JOB_WORKFLOW_KEY, businessId, contract.jobId],
      });
    },
  });
}

/** Adds the business's signature, full name and date to a draft contract. */
export function useSignContractAsBusiness() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: SignContractInput }) =>
      contracts.signAsBusiness(businessId, id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contracts', businessId] });
    },
  });
}

/**
 * Replaces a sent or signed contract, which can no longer change: cancels it, then drafts a
 * new one for the job (POST /jobs/:id/contract/generate), which starts again as a draft.
 */
export function useRedraftContract() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'contract' },
    mutationFn: async ({ contractId, jobId }: { contractId: string; jobId: string }) => {
      await contracts.update(businessId, contractId, { status: 'cancelled' });
      return jobs.generateContract(businessId, jobId);
    },
    // Refresh even when drafting fails: the old contract may already be cancelled.
    onSettled: (_data, _error, { jobId }) => {
      void queryClient.invalidateQueries({ queryKey: ['contracts', businessId] });
      void queryClient.invalidateQueries({ queryKey: [JOB_WORKFLOW_KEY, businessId, jobId] });
      void queryClient.invalidateQueries({ queryKey: [AI_SUGGESTIONS_KEY, businessId] });
    },
  });
}

export function useDeleteContract() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'deleting' },
    mutationFn: (id: string) => contracts.delete(businessId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['contracts', businessId] });
    },
  });
}

/**
 * Sends a job's contract with a signing link (POST /jobs/:id/contract/send). The contract is
 * marked sent only once the mail provider accepts the email.
 */
export function useSendJobContract() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'sending' },
    mutationFn: (jobId: string) => jobs.sendContract(businessId, jobId),
    onSuccess: (_result, jobId) => {
      void queryClient.invalidateQueries({ queryKey: ['contracts', businessId] });
      void queryClient.invalidateQueries({ queryKey: [JOB_WORKFLOW_KEY, businessId, jobId] });
      void queryClient.invalidateQueries({ queryKey: [AI_SUGGESTIONS_KEY, businessId] });
    },
  });
}

export function useGetContractPdf() {
  const { businessId } = useBusinessAuth();

  return useMutation({
    meta: { processing: 'pdf' },
    mutationFn: (id: string) => contracts.getPdf(businessId, id),
  });
}
