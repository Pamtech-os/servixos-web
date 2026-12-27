'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { roles, type CreateRoleInput, type UpdateRoleInput } from '@/lib/api-client';
import { useBusinessAuth } from '@/hooks/use-business-auth';
import { ME_KEY } from '@/hooks/queries/use-me';

export function useCreateRole() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRoleInput) => roles.create(businessId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['roles', businessId] });
    },
  });
}

export function useUpdateRole() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateRoleInput }) =>
      roles.update(businessId, id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['roles', businessId] });
      // The editor may have changed their own role.
      void queryClient.invalidateQueries({ queryKey: [ME_KEY, businessId] });
    },
  });
}

export function useDeleteRole() {
  const { businessId } = useBusinessAuth();
  const queryClient = useQueryClient();

  return useMutation({
    meta: { processing: 'deleting' },
    mutationFn: (id: string) => roles.delete(businessId, id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['roles', businessId] });
      // The editor may have changed their own role.
      void queryClient.invalidateQueries({ queryKey: [ME_KEY, businessId] });
    },
  });
}
