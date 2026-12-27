const MASK = '•••';

/** Hides all but a hint of each part: keeps 1–2 leading characters of the name and domain, and the TLD. */
const keep = (part: string) => (part.length > 4 ? part.slice(0, 2) : part.slice(0, 1));

/**
 * `jane.doe@gmail.com` → `ja•••@gm•••.com`, enough for the owner of the address to recognise it
 * without showing it to anyone looking at the screen. O(n) in the address length.
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf('@');
  if (at <= 0) return MASK;

  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  // No dot (or a leading one): there is no TLD to keep, so mask the whole domain name.
  const name = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';

  return `${keep(local)}${MASK}@${name ? `${keep(name)}${MASK}` : MASK}${tld}`;
}
