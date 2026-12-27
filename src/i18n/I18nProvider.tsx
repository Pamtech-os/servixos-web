'use client';

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';
import { EN_MESSAGES, type Messages } from './messages/en';
import { browserLanguage, directionOf, isLanguage, type Language } from './languages';
import { applyDateLocale } from './date-locale';
import { setRequestLanguage } from './request-language';
import {
  translate,
  translatePlural,
  type PluralKey,
  type TranslationKey,
  type TranslationValues,
} from './translate';

const STORAGE_KEY = 'servix.language';

// Loaded on demand so English-only users never download other dictionaries
const LOADERS: Record<Exclude<Language, 'en'>, () => Promise<Messages>> = {
  fr: () => import('./messages/fr').then((m) => m.FR_MESSAGES),
  es: () => import('./messages/es').then((m) => m.ES_MESSAGES),
  pt: () => import('./messages/pt').then((m) => m.PT_MESSAGES),
  de: () => import('./messages/de').then((m) => m.DE_MESSAGES),
  ar: () => import('./messages/ar').then((m) => m.AR_MESSAGES),
};

interface I18nContextValue {
  language: Language;
  dir: 'ltr' | 'rtl';
  /** Switches the whole app at once; does not save it to the account. */
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey, values?: TranslationValues) => string;
  /**
   * The plural form of `key` for `count` in the current language. `{count}` is filled with the
   * count formatted for the language ("1,068"); pass `count` in `values` to override it.
   */
  tp: (key: PluralKey, count: number, values?: TranslationValues) => string;
  /** A whole or decimal number formatted for the current language, e.g. "1,068". */
  formatNumber: (value: number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function storedLanguage(): Language | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return isLanguage(value) ? value : null;
  } catch {
    return null;
  }
}

// Tiny external store, so the server renders English and hydration then
// switches to this device's language without setting state inside an effect
let deviceLanguage: Language | null = null;
const listeners = new Set<() => void>();

const languageStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  // The last language used on this device, else the browser's. The signed-in
  // account's own choice replaces it once /auth/me loads.
  getSnapshot(): Language {
    deviceLanguage ??= storedLanguage() ?? browserLanguage();
    return deviceLanguage;
  },
  getServerSnapshot: (): Language => 'en',
  set(next: Language) {
    deviceLanguage = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Private mode: the account still remembers it
    }
    listeners.forEach((listener) => listener());
  },
};

/**
 * The active language, for formatting in plain functions outside React.
 * Components still re-render on change because they read `useT`/`useI18n`.
 */
export function currentLanguage(): Language {
  return typeof window === 'undefined' ? 'en' : languageStore.getSnapshot();
}

export function I18nProvider({ children }: PropsWithChildren) {
  const language = useSyncExternalStore(
    languageStore.subscribe,
    languageStore.getSnapshot,
    languageStore.getServerSnapshot
  );
  const [dictionary, setDictionary] = useState<Messages>(EN_MESSAGES);

  useEffect(() => {
    let cancelled = false;
    setRequestLanguage(language);
    applyDateLocale(language);
    if (!document.querySelector('[data-public-site]')) {
      document.documentElement.lang = language;
      document.documentElement.dir = directionOf(language);
    }

    // Keep showing the previous dictionary until the new one arrives, so the
    // screen never flashes back to English mid-switch
    const load = language === 'en' ? Promise.resolve(EN_MESSAGES) : LOADERS[language]();
    load
      .then((messages) => {
        if (!cancelled) setDictionary(messages);
      })
      .catch(() => {
        if (!cancelled) setDictionary(EN_MESSAGES);
      });
    return () => {
      cancelled = true;
    };
  }, [language]);

  const value = useMemo<I18nContextValue>(() => {
    const pluralRules = new Intl.PluralRules(language);
    const numberFormat = new Intl.NumberFormat(language);
    const formatNumber = (n: number) => numberFormat.format(n);
    return {
      language,
      dir: directionOf(language),
      setLanguage: languageStore.set,
      t: (key, values) => translate(dictionary, EN_MESSAGES, key, values),
      tp: (key, count, values) =>
        translatePlural(dictionary, EN_MESSAGES, key, pluralRules.select(count), {
          count: formatNumber(count),
          ...values,
        }),
      formatNumber,
    };
  }, [dictionary, language]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used inside I18nProvider');
  return context;
}

/** The plural translate function for the current language. */
export function useTp(): I18nContextValue['tp'] {
  return useI18n().tp;
}

/** The translate function for the current language. */
export function useT(): I18nContextValue['t'] {
  return useI18n().t;
}

const englishT: I18nContextValue['t'] = (key, values) =>
  translate(EN_MESSAGES, EN_MESSAGES, key, values);

/**
 * Like useT, but falls back to English outside the provider, for error
 * screens that may render after the providers themselves failed.
 */
export function useSafeT(): I18nContextValue['t'] {
  return useContext(I18nContext)?.t ?? englishT;
}
