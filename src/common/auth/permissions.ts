'use client';

export interface PermissionParts {
  module: string;
  action: string;
}

const MODULE_ALIASES: Record<string, string[]> = {
  schedule: ['schedules'],
  schedules: ['schedule'],
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export function splitPermission(permission: string): PermissionParts {
  const raw = normalize(permission);
  if (!raw) return { module: '', action: '' };

  const colonIdx = raw.indexOf(':');
  const dotIdx = raw.indexOf('.');
  const splitIdx =
    colonIdx === -1
      ? dotIdx
      : dotIdx === -1
        ? colonIdx
        : Math.min(colonIdx, dotIdx);

  if (splitIdx === -1) return { module: raw, action: '' };

  return {
    module: raw.slice(0, splitIdx).trim(),
    action: raw.slice(splitIdx + 1).trim(),
  };
}

function expandModules(moduleName: string): Set<string> {
  const moduleKey = normalize(moduleName);
  return new Set([moduleKey, ...(MODULE_ALIASES[moduleKey] ?? [])]);
}

export function permissionMatches(granted: string, required: string): boolean {
  const grantedParts = splitPermission(granted);
  const requiredParts = splitPermission(required);

  if (!grantedParts.module || !requiredParts.module) return false;

  const moduleMatch =
    expandModules(grantedParts.module).has(requiredParts.module) ||
    expandModules(requiredParts.module).has(grantedParts.module);

  if (!moduleMatch) return false;

  if (!requiredParts.action) return true;
  return grantedParts.action === '*' || grantedParts.action === requiredParts.action;
}

export function hasPermission(granted: string[], required: string): boolean {
  return granted.some((permission) => permissionMatches(permission, required));
}

// ─── Fixed permissions on team roles ─────────────────────────────────────────
// Mirrors the API, which applies the same rule on every save and every request.

/** On for every team role: everyone sees the Dashboard. Hash set for O(1) lookup. */
export const ALWAYS_GRANTED_PERMISSIONS: ReadonlySet<string> = new Set(['dashboard.view']);

/** Never on a team role: managing roles stays with the owner. */
export function isNeverGrantedPermission(permission: string): boolean {
  return splitPermission(permission).module === 'roles';
}

/** True when fixed on, false when fixed off, null when the owner may choose. */
export function fixedPermissionState(permission: string): boolean | null {
  if (ALWAYS_GRANTED_PERMISSIONS.has(normalize(permission))) return true;
  if (isNeverGrantedPermission(permission)) return false;
  return null;
}

// ─── View dependencies ───────────────────────────────────────────────────────
// Mirrors the API: a role cannot create, edit or delete records it cannot see.

/** The view permission an action depends on (`clients.delete` → `clients.view`); null for a view. */
export function requiredViewPermission(permission: string): string | null {
  const { module, action } = splitPermission(permission);
  if (!module || !action || action === 'view') return null;
  return `${module}.view`;
}

/** True when `permission` is a view that a selected action of its module depends on. O(n). */
export function isRequiredView(permission: string, selected: readonly string[]): boolean {
  return selected.some((p) => p !== permission && requiredViewPermission(p) === permission);
}

/**
 * Adds the view each selected action depends on, when that view is one of `available`
 * (some modules have none). Hash set for O(1) membership; O(n + m).
 */
export function withRequiredViews(
  permissions: readonly string[],
  available: readonly string[]
): string[] {
  const known = new Set(available);
  const result = new Set(permissions);
  for (const permission of permissions) {
    const view = requiredViewPermission(permission);
    if (view && known.has(view)) result.add(view);
  }
  return [...result];
}

/** A team role's permissions with the fixed ones applied, duplicates dropped. O(n). */
export function withFixedPermissions(permissions: readonly string[]): string[] {
  const result = new Set<string>(ALWAYS_GRANTED_PERMISSIONS);
  for (const permission of permissions) {
    if (!isNeverGrantedPermission(permission)) result.add(permission);
  }
  return [...result];
}
