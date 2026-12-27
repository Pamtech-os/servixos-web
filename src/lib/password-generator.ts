// Look-alike characters (0/O, 1/l/I) are left out so a suggested password can be read back and retyped.
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '!@#$%^&*-_+=?';
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;

export const SUGGESTED_PASSWORD_LENGTH = 16;

// Uniform integer in [0, max) from the CSPRNG. Rejection sampling drops the top
// slice of the 32-bit range that would otherwise bias low values (modulo bias).
const randomIndex = (max: number): number => {
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buf = new Uint32Array(1);
  do {
    crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
};

const pick = (chars: string) => chars[randomIndex(chars.length)];

/**
 * A random password that always passes the account policy (10–64 chars, an uppercase
 * letter and a number), plus a lowercase letter and a symbol. O(n) in the length.
 */
export const generateStrongPassword = (length = SUGGESTED_PASSWORD_LENGTH): string => {
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < length) chars.push(pick(ALL));

  // Fisher–Yates, so the guaranteed characters don't sit at fixed positions.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};
