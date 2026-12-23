/**
 * Presets of Egyptian official holidays.
 *
 * Fixed-date holidays are set by law. The Coptic (Orthodox) Easter Monday,
 * Sham El Nessim, is calculated from the Julian Easter rule. Islamic holidays
 * follow the lunar Hijri calendar and are announced each year after the moon
 * sighting, and the cabinet may move holidays by decree, so every lunar date
 * here is an ESTIMATE that HR must confirm before relying on it.
 */

export interface HolidayPreset {
  /** Tenant calendar date, "YYYY-MM-DD". */
  ymd: string;
  name: string;
  nameAr: string;
  /** True when the date is an estimate HR must confirm. */
  estimated: boolean;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Orthodox (Julian-calendar) Easter Sunday as a Gregorian date, valid for
 * 1900-2099 (Meeus' Julian algorithm plus the 13-day calendar offset).
 */
export function orthodoxEasterYmd(year: number): string {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31); // Julian month
  const day = ((d + e + 114) % 31) + 1; // Julian day
  const gregorian = new Date(Date.UTC(year, month - 1, day + 13));
  return gregorian.toISOString().slice(0, 10);
}

/** Sham El Nessim: the Monday after Coptic Easter. */
export function shamElNessimYmd(year: number): string {
  const easter = orthodoxEasterYmd(year);
  const [y, m, d] = easter.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Holidays fixed by date every year. */
export function egyptFixedHolidays(year: number): HolidayPreset[] {
  const at = (m: number, d: number) => `${year}-${pad(m)}-${pad(d)}`;
  return [
    { ymd: at(1, 7), name: "Coptic Christmas", nameAr: "عيد الميلاد المجيد", estimated: false },
    { ymd: at(1, 25), name: "January 25 Revolution and Police Day", nameAr: "عيد ثورة 25 يناير وعيد الشرطة", estimated: false },
    { ymd: at(4, 25), name: "Sinai Liberation Day", nameAr: "عيد تحرير سيناء", estimated: false },
    { ymd: at(5, 1), name: "Labour Day", nameAr: "عيد العمال", estimated: false },
    { ymd: at(6, 30), name: "June 30 Revolution", nameAr: "ذكرى ثورة 30 يونيو", estimated: false },
    { ymd: at(7, 23), name: "July 23 Revolution", nameAr: "عيد ثورة 23 يوليو", estimated: false },
    { ymd: at(10, 6), name: "Armed Forces Day (October 6)", nameAr: "عيد القوات المسلحة (6 أكتوبر)", estimated: false },
  ];
}

/**
 * Estimated lunar holidays for 2027 (Hijri 1448-1449), from astronomical
 * new-moon dates. The government announces the real days each year.
 */
const EGYPT_2027_LUNAR: HolidayPreset[] = [
  { ymd: "2027-03-09", name: "Eid al-Fitr (day 1)", nameAr: "عيد الفطر (اليوم الأول)", estimated: true },
  { ymd: "2027-03-10", name: "Eid al-Fitr (day 2)", nameAr: "عيد الفطر (اليوم الثاني)", estimated: true },
  { ymd: "2027-03-11", name: "Eid al-Fitr (day 3)", nameAr: "عيد الفطر (اليوم الثالث)", estimated: true },
  { ymd: "2027-05-15", name: "Arafat Day", nameAr: "وقفة عرفات", estimated: true },
  { ymd: "2027-05-16", name: "Eid al-Adha (day 1)", nameAr: "عيد الأضحى (اليوم الأول)", estimated: true },
  { ymd: "2027-05-17", name: "Eid al-Adha (day 2)", nameAr: "عيد الأضحى (اليوم الثاني)", estimated: true },
  { ymd: "2027-05-18", name: "Eid al-Adha (day 3)", nameAr: "عيد الأضحى (اليوم الثالث)", estimated: true },
  { ymd: "2027-06-06", name: "Islamic New Year", nameAr: "رأس السنة الهجرية", estimated: true },
  { ymd: "2027-08-15", name: "Prophet's Birthday", nameAr: "المولد النبوي الشريف", estimated: true },
];

/** Egypt's official holidays of a year, sorted by date. Lunar ones are known here for 2027 only. */
export function egyptHolidays(year: number): HolidayPreset[] {
  const sham: HolidayPreset = { ymd: shamElNessimYmd(year), name: "Sham El Nessim", nameAr: "شم النسيم", estimated: false };
  return [...egyptFixedHolidays(year), sham, ...(year === 2027 ? EGYPT_2027_LUNAR : [])].sort((a, b) => a.ymd.localeCompare(b.ymd));
}

/** Every Egyptian official holiday for 2027, sorted by date. */
export const egyptHolidays2027 = () => egyptHolidays(2027);

/** Preset years offered in the settings page. */
export const HOLIDAY_PRESET_YEARS = [2027] as const;
