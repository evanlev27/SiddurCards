import type { DayKey } from './dates';

const MONTHS = ['Tishri', 'Heshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Adar I', 'Adar II', 'Nisan', 'Iyar', 'Sivan', 'Tamuz', 'Av', 'Elul'];

function makeFormatter(): Intl.DateTimeFormat | null {
  try {
    return new Intl.DateTimeFormat('en-u-ca-hebrew', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  } catch {
    return null;
  }
}

const formatter = makeFormatter();
const cache = new Map<DayKey, { month: string; day: number } | null>();

/** Hebrew month name and day for a calendar day, or null if the runtime has no Hebrew calendar. */
export function hebrewDate(day: DayKey): { month: string; day: number } | null {
  if (cache.has(day)) return cache.get(day)!;
  let result: { month: string; day: number } | null = null;
  try {
    const [y, m, d] = day.split('-').map(Number);
    const parts = formatter?.formatToParts(new Date(Date.UTC(y, m - 1, d, 12)));
    const month = parts?.find((p) => p.type === 'month')?.value;
    const dayNum = Number(parts?.find((p) => p.type === 'day')?.value);
    if (month && MONTHS.includes(month) && dayNum >= 1) result = { month, day: dayNum };
  } catch {
    /* unsupported calendar */
  }
  cache.set(day, result);
  return result;
}

/** Name of the Yom Tov (days when work is forbidden) on this day, or null. Chol HaMoed is not included. */
export function yomTov(day: DayKey, israel: boolean): string | null {
  const h = hebrewDate(day);
  if (!h) return null;
  const { month, day: d } = h;
  if (month === 'Tishri') {
    if (d === 1 || d === 2) return d === 2 && israel ? null : 'Rosh Hashanah';
    if (d === 10) return 'Yom Kippur';
    if (d === 15) return 'Sukkot';
    if (d === 16) return israel ? null : 'Sukkot';
    if (d === 22) return israel ? 'Shemini Atzeret / Simchat Torah' : 'Shemini Atzeret';
    if (d === 23) return israel ? null : 'Simchat Torah';
  }
  if (month === 'Nisan') {
    if (d === 15 || d === 21) return 'Pesach';
    if (d === 16 || d === 22) return israel ? null : 'Pesach';
  }
  if (month === 'Sivan') {
    if (d === 6) return 'Shavuot';
    if (d === 7) return israel ? null : 'Shavuot';
  }
  return null;
}
