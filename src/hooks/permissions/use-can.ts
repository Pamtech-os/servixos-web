'use client';

import { hasPermission } from '@/common/auth/permissions';
import { usePermissions } from '@/hooks/permissions/use-permissions';

/**
 * Whether the signed-in user holds a permission, for queries that should not run without it
 * (the API would refuse them). False while the role is still loading.
 */
export function useCan(permission: string): boolean {
  const { isOwner, permissions, isResolving } = usePermissions();
  return isOwner || (!isResolving && hasPermission(permissions, permission));
}
