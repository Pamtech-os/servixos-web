// Letters in any script (incl. accents) plus the separators real names use: space, hyphen,
// period and straight/curly apostrophes. Everything else (digits, symbols, emoji) is rejected.
const DISALLOWED_NAME_CHARS = /[^\p{L}\p{M} .'’-]/gu;
const LEADING_SEPARATORS = /^[ .'’-]+/u;
const SEPARATOR_RUN = /[ .'’-]{2,}/gu;

// A separator run collapses to its first char, except ". " which stays intact (e.g. "St. John").
const collapseSeparators = (run: string) => (run.startsWith('. ') ? '. ' : run[0]);

// Words of letters joined by a single separator ("Mary-Jane", "O'Brien", "St. John", "J.R."),
// optionally ending in a period for abbreviations ("Jr.").
const VALID_NAME = /^\p{L}[\p{L}\p{M}]*(?:(?:[ '’-]|\. ?)\p{L}[\p{L}\p{M}]*)*\.?$/u;

export const NAME_CHARS_MESSAGE =
  'can only contain letters, with single spaces, hyphens, apostrophes or periods between them';

// Used while typing, so a trailing separator ("Mary-") is kept for the user to keep typing.
export const sanitizePersonName = (value: string) =>
  value
    .replace(DISALLOWED_NAME_CHARS, '')
    .replace(LEADING_SEPARATORS, '')
    .replace(SEPARATOR_RUN, collapseSeparators);

export const isValidPersonName = (value: string) => VALID_NAME.test(value.trim());
