import type { useT } from '@/i18n/I18nProvider';
import type { TranslationKey } from '@/i18n/translate';
import { splitPermission } from './permissions';

type T = ReturnType<typeof useT>;

// Set for O(1) checks that a module or action has dictionary entries.
const MODULES = new Set([
  'dashboard',
  'clients',
  'invoices',
  'jobs',
  'contracts',
  'roles',
  'payments',
  'employees',
  'requests',
  'tasks',
  'analytics',
  'settings',
  'schedules',
  'time',
  'files',
]);
const ACTIONS = new Set(['view', 'create', 'edit', 'delete']);

const toTitleCase = (value: string) =>
  value.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const moduleId = (group: string) => (group === 'schedule' ? 'schedules' : group);

/** A permission module's name in the app language; unknown modules fall back to title case. */
export function permissionModuleName(group: string, t: T): string {
  const id = moduleId(group);
  return MODULES.has(id) ? t(`perms.mod_${id}` as TranslationKey) : toTitleCase(group);
}

/** A permission module's one-line description, or null when there is none. */
export function permissionModuleDescription(group: string, t: T): string | null {
  const id = moduleId(group);
  return MODULES.has(id) ? t(`perms.desc_${id}` as TranslationKey) : null;
}

/** A permission's action ("View", "Edit", …) in the app language. */
export function permissionActionName(permission: string, t: T): string {
  const { action } = splitPermission(permission);
  if (!action) return toTitleCase(permission);
  return ACTIONS.has(action) ? t(`perms.act_${action}` as TranslationKey) : toTitleCase(action);
}

/** "View Clients"-style label for a permission, in the app language's word order. */
export function permissionLabel(permission: string, t: T): string {
  const { module: group } = splitPermission(permission);
  return t('perms.label', {
    action: permissionActionName(permission, t),
    module: permissionModuleName(group, t),
  });
}
