'use client';

import type { Locale } from 'date-fns';
import { setDefaultOptions } from 'date-fns';
import { ar, de, enUS, es, fr, pt } from 'date-fns/locale';
import { useI18n } from './I18nProvider';
import type { Language } from './languages';

const DATE_LOCALES: Record<Language, Locale> = { en: enUS, fr, es, pt, de, ar };

/** Makes every date-fns `format(...)` in the app use `language`. */
export function applyDateLocale(language: Language): void {
  setDefaultOptions({ locale: DATE_LOCALES[language] });
}

/** date-fns locale for the current language ("3 minutes ago" → "il y a 3 minutes"). */
export function useDateLocale(): Locale {
  return DATE_LOCALES[useI18n().language];
}
