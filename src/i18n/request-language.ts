import { DEFAULT_LANGUAGE, type Language } from './languages';

// Module-level so the non-React API client can send it with every request.
let current: Language = DEFAULT_LANGUAGE;

/** Called by the I18nProvider whenever the user's language changes. */
export function setRequestLanguage(language: Language): void {
  current = language;
}

/** Sent as Accept-Language so the API answers (errors included) in this language. */
export function getRequestLanguage(): Language {
  return current;
}
