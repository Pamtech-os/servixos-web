'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { clients, type CreateClientInput, type UpdateClientInput } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';

export function useCreateClient() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateClientInput) => clients.create(businessId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clients', businessId] });
    },
  });
}

export function useUpdateClient() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateClientInput }) =>
      clients.update(businessId, id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clients', businessId] });
    },
  });
}

export function useDeleteClient() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'deleting' },
    mutationFn: (id: string) => clients.delete(businessId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['clients', businessId] });
    },
  });
}

export function useExportClient() {
  const { businessId } = useBusinessAuth();

  return useMutation({
    meta: { processing: 'exporting' },
    mutationFn: (id: string) => clients.export(businessId, id),
  });
}

export function useUpdateClientEmail() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, email }: { id: string; email: string }) =>
      clients.updateEmail(businessId, id, email),
    onSuccess: ({ client }) => {
      queryClient.setQueryData(['clients', businessId, client._id], client);
      void queryClient.invalidateQueries({ queryKey: ['clients', businessId] });
      // The client's booking requests move to the new email in the background.
      void queryClient.invalidateQueries({ queryKey: ['requests', businessId] });
    },
  });
}
