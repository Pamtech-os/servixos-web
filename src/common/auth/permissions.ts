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

/** A team role's permissions with the fixed ones applied, duplicates dropped. O(n). */
export function withFixedPermissions(permissions: readonly string[]): string[] {
  const result = new Set<string>(ALWAYS_GRANTED_PERMISSIONS);
  for (const permission of permissions) {
    if (!isNeverGrantedPermission(permission)) result.add(permission);
  }
  return [...result];
}
