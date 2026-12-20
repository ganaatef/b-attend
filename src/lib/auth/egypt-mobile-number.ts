export function asciiDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));
}

/** Accept local Egyptian mobile numbers or their international form. */
export function normalizeEgyptianMobile(value: string): string | null {
  const raw = asciiDigits(value).trim().replace(/[\s()-]/g, "");
  if (/^01[0125]\d{8}$/.test(raw)) return `+20${raw.slice(1)}`;
  if (/^(?:(?:\+|00)?20)1[0125]\d{8}$/.test(raw)) return `+20${raw.slice(-10)}`;
  if (/^1[0125]\d{8}$/.test(raw)) return `+20${raw}`;
  return null;
}
