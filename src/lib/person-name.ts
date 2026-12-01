// Letters in any script (incl. accents), plus space, hyphen, period and straight/curly apostrophes.
const DISALLOWED_NAME_CHARS = /[^\p{L}\p{M} .'’-]/gu;
const VALID_NAME = /^\p{L}[\p{L}\p{M} .'’-]*$/u;

export const NAME_CHARS_MESSAGE =
  'can only contain letters, spaces, hyphens, apostrophes and periods';

export const sanitizePersonName = (value: string) => value.replace(DISALLOWED_NAME_CHARS, '');

export const isValidPersonName = (value: string) => VALID_NAME.test(value.trim());
