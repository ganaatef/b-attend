export function asciiDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
}

/** Gulf mobiles, written with their country code (+ or 00). */
const GULF_MOBILE = /^\+(?:9665\d{8}|9715\d{8}|965[4569]\d{7}|974[3567]\d{7}|973[36]\d{7}|968[79]\d{7})$/;

/** Accept local Egyptian mobile numbers or their international form, and Gulf numbers with a country code. */
export function normalizeEgyptianMobile(value: string): string | null {
  const raw = asciiDigits(value).trim().replace(/[\s()-]/g, "");
  if (/^01[0125]\d{8}$/.test(raw)) return `+20${raw.slice(1)}`;
  if (/^(?:(?:\+|00)?20)1[0125]\d{8}$/.test(raw)) return `+20${raw.slice(-10)}`;
  if (/^1[0125]\d{8}$/.test(raw)) return `+20${raw}`;
  const international = raw.replace(/^00/, "+");
  return GULF_MOBILE.test(international) ? international : null;
}
