'use client';

import { useAuth } from '@/contexts/AuthContext';
import { useMe } from '@/hooks/queries/use-me';

export interface ResolvedPermissions {
  isOwner: boolean;
  permissions: string[];
  roleName: string | null;
  isResolving: boolean;
}

/**
 * The signed-in user's permissions, from GET /auth/me. Fails closed: until the
 * profile loads, or if it fails, a non-owner has no permissions.
 */
export function usePermissions(): ResolvedPermissions {
  const { auth } = useAuth();
  const meQuery = useMe();

  const isOwner = auth.userRole === 'owner' || meQuery.data?.isOwner === true;

  return {
    isOwner,
    permissions: meQuery.data?.permissions ?? [],
    roleName: meQuery.data?.role?.name ?? null,
    isResolving: !isOwner && meQuery.isLoading,
  };
}
