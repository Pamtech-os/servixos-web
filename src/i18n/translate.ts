import type { Messages } from './messages/en';

type Join<K extends string, P extends string> = `${K}.${P}`;

/** Every dot path to a string in the dictionary, e.g. "nav.dashboard". */
export type TranslationKey<T = Messages> = {
  [K in keyof T & string]: T[K] extends string ? K : Join<K, TranslationKey<T[K]>>;
}[keyof T & string];

export type TranslationValues = Record<string, string | number>;

function lookup(dictionary: unknown, key: string): string | undefined {
  let node: unknown = dictionary;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/**
 * The text for `key` in `dictionary`, falling back to English when a
 * translation is missing, with `{name}` placeholders filled from `values`.
 */
export function translate(
  dictionary: Messages,
  fallback: Messages,
  key: TranslationKey,
  values?: TranslationValues
): string {
  const template = lookup(dictionary, key) ?? lookup(fallback, key) ?? key;
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match
  );
}
