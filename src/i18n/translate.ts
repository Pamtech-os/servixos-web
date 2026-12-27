import type { Messages } from './messages/en';

type Join<K extends string, P extends string> = `${K}.${P}`;

/** The CLDR plural categories Intl.PluralRules can return. */
export type PluralCategory = Intl.LDMLPluralRule;

/**
 * One text per plural category. `other` is required; a language adds the categories it needs
 * (Arabic uses all six), and any category it leaves out falls back to `other`.
 */
export type PluralForms = { other: string } & Partial<Record<PluralCategory, string>>;

/** True for a `{ one, other, … }` entry, as opposed to a group of keys. */
type IsPlural<V> = V extends PluralForms
  ? Exclude<keyof V, PluralCategory> extends never
    ? true
    : false
  : false;

/** Every dot path to a string in the dictionary, e.g. "nav.dashboard". */
export type TranslationKey<T = Messages> = {
  [K in keyof T & string]: T[K] extends string
    ? K
    : IsPlural<T[K]> extends true
      ? never
      : Join<K, TranslationKey<T[K]>>;
}[keyof T & string];

/** Every dot path to a plural entry, e.g. "aiCredits.left". Use with `tp`. */
export type PluralKey<T = Messages> = {
  [K in keyof T & string]: T[K] extends string
    ? never
    : IsPlural<T[K]> extends true
      ? K
      : Join<K, PluralKey<T[K]>>;
}[keyof T & string];

export type TranslationValues = Record<string, string | number>;

function lookupNode(dictionary: unknown, key: string): unknown {
  let node: unknown = dictionary;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

function lookup(dictionary: unknown, key: string): string | undefined {
  const node = lookupNode(dictionary, key);
  return typeof node === 'string' ? node : undefined;
}

function fill(template: string, values?: TranslationValues): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match
  );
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
  return fill(lookup(dictionary, key) ?? lookup(fallback, key) ?? key, values);
}

function pluralForm(dictionary: unknown, key: string, category: PluralCategory): string | undefined {
  const node = lookupNode(dictionary, key) as Partial<PluralForms> | undefined;
  if (!node || typeof node !== 'object') return undefined;
  return node[category] ?? node.other;
}

/**
 * The plural form of `key` for `category` (from Intl.PluralRules on the reader's language).
 * A missing translation falls back to English's `other`, never to another language's rule.
 */
export function translatePlural(
  dictionary: Messages,
  fallback: Messages,
  key: PluralKey,
  category: PluralCategory,
  values: TranslationValues
): string {
  const template =
    pluralForm(dictionary, key, category) ?? pluralForm(fallback, key, 'other') ?? key;
  return fill(template, values);
}
