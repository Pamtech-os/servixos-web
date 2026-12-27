'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  invoices,
  type CreateInvoiceInput,
  type UpdateInvoiceInput,
  type UpdateInvoiceSetupInput,
} from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { trackedSuggestionsKey } from '@/hooks/queries/use-ai-suggestions';
import { INVOICE_SETUP_KEY } from '@/hooks/queries/use-invoices';

export function useCreateInvoice() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateInvoiceInput) => invoices.create(businessId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invoices', businessId] });
      void queryClient.invalidateQueries({ queryKey: trackedSuggestionsKey(businessId) });
    },
  });
}

export function useUpdateInvoice() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateInvoiceInput }) =>
      invoices.update(businessId, id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invoices', businessId] });
      void queryClient.invalidateQueries({ queryKey: trackedSuggestionsKey(businessId) });
    },
  });
}

export function useDeleteInvoice() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'deleting' },
    mutationFn: (id: string) => invoices.delete(businessId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invoices', businessId] });
      void queryClient.invalidateQueries({ queryKey: trackedSuggestionsKey(businessId) });
      // The server deletes the invoice's payments too and recalculates the client balance.
      void queryClient.invalidateQueries({ queryKey: ['payments', businessId] });
      void queryClient.invalidateQueries({ queryKey: ['clients', businessId] });
    },
  });
}

export function useSendInvoice() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'sending' },
    mutationFn: (id: string) => invoices.send(businessId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invoices', businessId] });
      void queryClient.invalidateQueries({ queryKey: trackedSuggestionsKey(businessId) });
    },
  });
}

export function useGetInvoicePdf() {
  const { businessId } = useBusinessAuth();

  return useMutation({
    meta: { processing: 'pdf' },
    mutationFn: (id: string) => invoices.getPdf(businessId, id),
  });
}

/** Owner only. The response is the full setup, so the cache is replaced, not refetched. */
export function useUpdateInvoiceSetup() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateInvoiceSetupInput) => invoices.updateSetup(businessId, input),
    onSuccess: (setup) => {
      queryClient.setQueryData([INVOICE_SETUP_KEY, businessId], setup);
    },
  });
}
