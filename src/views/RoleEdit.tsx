'use client';

import { useT } from '@/i18n/I18nProvider';
import {
  permissionActionName,
  permissionLabel,
  permissionModuleDescription,
  permissionModuleName,
} from '@/common/auth/permission-labels';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, Loader2, Search, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import { getApiErrorMessage } from '@/common/network/http-client';
import {
  fixedPermissionState,
  isRequiredView,
  splitPermission,
  withFixedPermissions,
  withRequiredViews,
} from '@/common/auth/permissions';
import { useRole, usePermissions } from '@/hooks/queries/use-roles';
import { useCreateRole, useUpdateRole } from '@/hooks/mutations/use-roles';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const toTitleCase = (value: string) =>
  value.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());


// ─── Circular toggle ──────────────────────────────────────────────────────────

function CircleToggle({
  checked,
  indeterminate,
  onChange,
  size = 'md',
  disabled = false,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  label?: string;
}) {
  const dim = size === 'sm' ? 'h-[18px] w-[18px]' : 'h-5 w-5';
  const iconSize = size === 'sm' ? 8 : 10;
  const dotSize = size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2';
  const active = checked || indeterminate;

  return (
    <button
      type='button'
      role='checkbox'
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border-2 transition-all',
        dim,
        active
          ? 'border-primary bg-primary'
          : 'border-muted-foreground/40 bg-transparent',
        !active && !disabled && 'hover:border-primary/50',
        disabled && 'cursor-not-allowed opacity-50',
      )}
    >
      {checked && (
        <Check size={iconSize} className='text-primary-foreground' strokeWidth={3} />
      )}
      {!checked && indeterminate && (
        <div className={cn('rounded-full bg-primary-foreground', dotSize)} />
      )}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

// One shared empty list, so effects that depend on the permissions don't rerun every render.
const NO_PERMISSIONS: string[] = [];

const RoleEdit = () => {
  const t = useT();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? '';
  const isNew = id === 'new';

  const { data: existingRole, isLoading: isLoadingRole } = useRole(id);
  const { data: apiPermissions = NO_PERMISSIONS, isLoading: isLoadingPermissions } =
    usePermissions();
  const createRole = useCreateRole();
  const updateRole = useUpdateRole();

  const [roleName, setRoleName] = useState('');
  // A new team role starts with the permissions every role has.
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>(() =>
    withFixedPermissions([])
  );
  const [nameError, setNameError] = useState('');
  const [permissionError, setPermissionError] = useState('');
  const [permissionQuery, setPermissionQuery] = useState('');

  useEffect(() => {
    if (existingRole && !isLoadingPermissions) {
      setRoleName(existingRole.name);
      // The owner role keeps everything; team roles show the fixed permissions as they apply.
      // Keys the app no longer offers (still stored on older roles) are dropped.
      const offered = new Set(apiPermissions);
      const stored = existingRole.permissions.filter((p) => offered.has(p));
      setSelectedPermissions(
        existingRole.isOwnerRole
          ? stored
          : withRequiredViews(withFixedPermissions(stored), apiPermissions)
      );
    }
  }, [existingRole, apiPermissions, isLoadingPermissions]);

  // Group API permissions by module segment (supports both "module:action" and "module.action")
  const permissionGroups = useMemo(() => {
    const groups: Record<string, string[]> = {};
    apiPermissions.forEach((p) => {
      const { module: group } = splitPermission(p);
      if (group) {
        if (!groups[group]) groups[group] = [];
        groups[group].push(p);
      }
    });
    return groups;
  }, [apiPermissions]);

  const filteredGroups = useMemo<Array<[string, string[]]>>(() => {
    const q = permissionQuery.trim().toLowerCase();
    return Object.entries(permissionGroups)
      .map(([group, perms]) => {
        const filtered = perms.filter((perm) => {
          if (!q) return true;
          const { action = '' } = splitPermission(perm);
          return `${group} ${action} ${toTitleCase(group)} ${toTitleCase(action)} ${permissionLabel(perm, t)}`
            .toLowerCase()
            .includes(q);
        });
        return [group, filtered] as [string, string[]];
      })
      .filter(([, perms]) => perms.length > 0);
  }, [permissionGroups, permissionQuery, t]);

  const visiblePermissions = useMemo(
    () => filteredGroups.flatMap(([, perms]) => perms),
    [filteredGroups],
  );

  /** Fixed permissions (Dashboard on, Roles off) cannot be changed on a team role. */
  const isEditable = (perm: string) => fixedPermissionState(perm) === null;

  /** Every change keeps the view that a selected create, edit or delete depends on. */
  const updateSelection = (change: (prev: string[]) => string[]) =>
    setSelectedPermissions((prev) => withRequiredViews(change(prev), apiPermissions));

  /** A view stays on while a create, edit or delete of its module is selected. */
  const isViewLocked = (perm: string) => isRequiredView(perm, selectedPermissions);

  const togglePermission = (perm: string) => {
    if (!isEditable(perm)) return;
    if (selectedPermissions.includes(perm) && isViewLocked(perm)) return;
    setPermissionError('');
    updateSelection((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm],
    );
  };

  const toggleGroup = (groupPerms: string[]) => {
    const editable = groupPerms.filter(isEditable);
    if (editable.length === 0) return;
    setPermissionError('');
    const allSelected = editable.every((p) => selectedPermissions.includes(p));
    if (allSelected) {
      updateSelection((prev) => prev.filter((p) => !editable.includes(p)));
    } else {
      updateSelection((prev) => [...new Set([...prev, ...editable])]);
    }
  };

  const editableVisible = visiblePermissions.filter(isEditable);

  const selectAllVisible = () => {
    if (editableVisible.length === 0) return;
    setPermissionError('');
    updateSelection((prev) => [...new Set([...prev, ...editableVisible])]);
  };

  const clearVisible = () => {
    if (editableVisible.length === 0) return;
    const s = new Set<string>(editableVisible);
    updateSelection((prev) => prev.filter((p) => !s.has(p)));
  };

  const isSaving = createRole.isPending || updateRole.isPending;

  const handleSave = () => {
    if (!roleName.trim()) {
      setNameError(t('roles.nameRequired'));
      return;
    }
    if (roleName.trim().length > 60) {
      setNameError(t('roles.nameTooLong'));
      return;
    }
    if (selectedPermissions.length === 0) {
      setPermissionError(t('roles.selectOne'));
      return;
    }

    const name = roleName.trim();

    if (isNew) {
      createRole.mutate(
        { name, permissions: selectedPermissions },
        {
          onSuccess: () => {
            toast.success(t('roles.created'), { description: t('roles.createdBody', { name }) });
            router.push('/roles');
          },
          onError: (err) => {
            toast.error(t('roles.createFailed'), { description: getApiErrorMessage(err) });
          },
        },
      );
    } else {
      updateRole.mutate(
        { id, input: { name, permissions: selectedPermissions } },
        {
          onSuccess: () => {
            toast.success(t('roles.updated'), { description: t('roles.updatedBody', { name }) });
            router.push('/roles');
          },
          onError: (err) => {
            toast.error(t('roles.updateFailed'), { description: getApiErrorMessage(err) });
          },
        },
      );
    }
  };

  const isLocked = !isNew && existingRole?.isOwnerRole;
  // System role names identify the role, so only their permissions can change
  const isNameLocked = !isNew && !isLocked && !!existingRole?.isSystem;
  const pageTitle = isNew ? t('roles.create') : t('roles.editTitle');
  const pageSubtitle = isNew
    ? t('roles.createSubtitle')
    : t('roles.editSubtitle');

  // ─── Loading skeleton ────────────────────────────────────────────────────────

  if ((!isNew && isLoadingRole) || isLoadingPermissions) {
    return (
      <div className='space-y-6'>
        <div className='flex items-center gap-3'>
          <Skeleton className='h-9 w-9 rounded-lg' />
          <div className='space-y-1.5'>
            <Skeleton className='h-7 w-36' />
            <Skeleton className='h-4 w-56' />
          </div>
        </div>
        <Skeleton className='h-10 w-full' />
        <div className='grid gap-4 md:grid-cols-2'>
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className='h-48 w-full rounded-xl' />
          ))}
        </div>
      </div>
    );
  }

  // ─── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className='space-y-6'>
      {/* Page header */}
      <div className='flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'>
        <div className='flex items-start gap-3'>
          <Button
            variant='outline'
            size='icon'
            className='mt-0.5 shrink-0'
            onClick={() => router.push('/roles')}
            disabled={isSaving}
          >
            <ArrowLeft size={16} />
          </Button>
          <div className='flex items-center gap-3'>
            <div className='gradient-bg flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-primary-foreground shadow-sm'>
              <ShieldCheck size={19} />
            </div>
            <div>
              <h1 className='font-display text-2xl font-bold md:text-3xl'>{pageTitle}</h1>
              <p className='text-sm text-muted-foreground'>{pageSubtitle}</p>
            </div>
          </div>
        </div>

        <div className='flex items-center gap-2 self-end sm:self-auto'>
          <Button
            variant='outline'
            onClick={() => router.push('/roles')}
            disabled={isSaving}
          >
            {t('roles.cancel')}
          </Button>
          <Button
            onClick={handleSave}
            className='gradient-bg text-primary-foreground'
            disabled={isSaving || isLocked}
          >
            {isSaving ? (
              <>
                <Loader2 size={15} className='me-1.5 animate-spin' />
                {t('roles.saving')}
              </>
            ) : (
              <>
                <Check size={15} className='me-1.5' />
                {isNew ? t('roles.create') : t('roles.update')}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Role name */}
      <div className='space-y-2'>
        <Label htmlFor='role-name' className='text-sm font-semibold'>
          {t('roles.nameLabel')}
        </Label>
        <Input
          id='role-name'
          placeholder={t('roles.namePlaceholder')}
          value={roleName}
          onChange={(e) => {
            setRoleName(e.target.value);
            setNameError('');
          }}
          className={cn(
            'max-w-sm',
            nameError && 'border-destructive',
            isNameLocked && 'cursor-default bg-muted text-muted-foreground'
          )}
          maxLength={60}
          disabled={isSaving || isLocked}
          readOnly={isNameLocked}
          aria-describedby={isNameLocked ? 'role-name-locked' : undefined}
        />
        {nameError && <p className='text-xs text-destructive'>{nameError}</p>}
        {isLocked && (
          <p className='text-xs text-muted-foreground'>{t('roles.locked')}</p>
        )}
        {isNameLocked && (
          <p id='role-name-locked' className='text-xs text-muted-foreground'>
            {t('roles.systemNameLocked')}
          </p>
        )}
      </div>

      {/* Permissions */}
      <div className='space-y-4'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <div>
            <p className='text-sm font-semibold'>{t('roles.permissions')}</p>
            <p className='text-xs text-muted-foreground'>
              {t('roles.permissionsHelp')}
            </p>
          </div>
          <Badge className='gradient-bg text-primary-foreground'>
            {t('roles.selectedOf', {
              selected: selectedPermissions.length,
              total: apiPermissions.length,
            })}
          </Badge>
        </div>

        {/* Search + bulk actions */}
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative min-w-[220px] flex-1 sm:max-w-sm'>
            <Search className='pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={permissionQuery}
              onChange={(e) => setPermissionQuery(e.target.value)}
              placeholder={t('roles.search')}
              className='ps-9'
              disabled={isLocked}
            />
          </div>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={selectAllVisible}
            disabled={isLocked || editableVisible.length === 0}
          >
            {t('roles.selectVisible')}
          </Button>
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={clearVisible}
            disabled={isLocked || editableVisible.length === 0}
          >
            {t('roles.clearVisible')}
          </Button>
        </div>

        {!isLocked && <p className='text-xs text-muted-foreground'>{t('roles.fixedHint')}</p>}

        {permissionError && <p className='text-xs text-destructive'>{permissionError}</p>}

        {/* Permission group grid */}
        {filteredGroups.length === 0 ? (
          <div className='rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground'>
            {t('roles.noMatch')}
          </div>
        ) : (
          <div className='grid gap-3 md:grid-cols-2'>
            {filteredGroups.map(([group, perms], gi) => {
              const selectedCount = perms.filter((p) => selectedPermissions.includes(p)).length;
              const allChecked = selectedCount === perms.length;
              const someChecked = selectedCount > 0 && !allChecked;
              const groupFixed = !isLocked && !perms.some(isEditable);

              return (
                <motion.div
                  key={group}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: gi * 0.03 }}
                  className='rounded-xl border border-border bg-card'
                >
                  {/* Group header */}
                  <div className='flex items-start justify-between gap-3 border-b border-border px-4 py-3'>
                    <div className='min-w-0'>
                      <p className='font-semibold leading-none'>{permissionModuleName(group, t)}</p>
                      <p className='mt-1 text-xs text-muted-foreground'>
                        {permissionModuleDescription(group, t) ?? t('roles.permissionSet')}
                      </p>
                    </div>
                    <div className='flex shrink-0 items-center gap-2'>
                      <span className='rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground'>
                        {selectedCount}/{perms.length}
                      </span>
                      <CircleToggle
                        checked={allChecked}
                        indeterminate={someChecked}
                        onChange={() => !isLocked && toggleGroup(perms)}
                        size='md'
                        disabled={groupFixed}
                      />
                    </div>
                  </div>

                  {/* Permission items */}
                  <div className='divide-y divide-border/60'>
                    {perms.map((perm) => {
                      const checked = selectedPermissions.includes(perm);
                      const fixed = isLocked ? null : fixedPermissionState(perm);
                      const viewLocked =
                        !isLocked && fixed === null && checked && isViewLocked(perm);
                      const readOnly = isLocked || fixed !== null || viewLocked;
                      return (
                        <label
                          key={perm}
                          className={cn(
                            'flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 transition-colors',
                            !readOnly && 'hover:bg-muted/40',
                            readOnly && 'cursor-default opacity-60',
                            checked && !readOnly && 'bg-primary/5',
                          )}
                        >
                          <div className='min-w-0'>
                            <p className='text-sm font-medium leading-none'>{permissionActionName(perm, t)}</p>
                            <p className='mt-0.5 text-[11px] text-muted-foreground'>
                              {permissionLabel(perm, t)}
                            </p>
                          </div>
                          <div className='flex shrink-0 items-center gap-2'>
                            {fixed !== null && (
                              <span className='rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground'>
                                {fixed ? t('roles.fixedAlwaysOn') : t('roles.fixedOwnerOnly')}
                              </span>
                            )}
                            {viewLocked && (
                              <span className='rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground'>
                                {t('roles.viewRequired')}
                              </span>
                            )}
                            <CircleToggle
                              checked={checked}
                              onChange={() => !readOnly && togglePermission(perm)}
                              size='sm'
                              disabled={fixed !== null || viewLocked}
                              label={
                                viewLocked
                                  ? t('roles.viewRequired')
                                  : fixed === null
                                    ? undefined
                                    : fixed
                                      ? t('roles.fixedAlwaysOn')
                                      : t('roles.fixedOwnerOnly')
                              }
                            />
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom action bar */}
      <div className='flex justify-end gap-2 border-t border-border pt-6'>
        <Button variant='outline' onClick={() => router.push('/roles')} disabled={isSaving}>
          {t('roles.cancel')}
        </Button>
        <Button
          onClick={handleSave}
          className='gradient-bg text-primary-foreground'
          disabled={isSaving || isLocked}
        >
          {isSaving ? (
            <>
              <Loader2 size={15} className='me-1.5 animate-spin' />
              {t('roles.saving')}
            </>
          ) : (
            <>
              <Check size={15} className='me-1.5' />
              {isNew ? t('roles.create') : t('roles.update')}
            </>
          )}
        </Button>
      </div>
    </div>
  );
};

export default RoleEdit;
