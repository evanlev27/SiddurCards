import { describe, expect, it } from 'vitest';
import { hebrewDate, yomTov } from './hebcal';

const diaspora = (d: string) => yomTov(d, false) !== null;
const israel = (d: string) => yomTov(d, true) !== null;

describe('hebrewDate', () => {
  it('reads the Hebrew calendar from Intl', () => {
    expect(hebrewDate('2024-10-03')).toEqual({ month: 'Tishri', day: 1 });
    expect(hebrewDate('2025-06-02')).toEqual({ month: 'Sivan', day: 6 });
  });
});

describe('yomTov (Diaspora)', () => {
  it.each([
    '2024-10-03', '2024-10-04', '2024-10-12', '2024-10-17', '2024-10-18', '2024-10-24', '2024-10-25',
    '2025-04-13', '2025-04-14', '2025-04-19', '2025-04-20', '2025-06-02', '2025-06-03',
    '2025-09-23', '2025-09-24', '2025-10-02', '2025-10-07', '2025-10-08', '2025-10-14', '2025-10-15',
    '2026-04-02', '2026-04-03', '2026-04-08', '2026-04-09', '2026-05-22', '2026-05-23',
    '2026-09-12', '2026-09-13', '2026-09-21', '2027-04-22',
  ])('%s is Yom Tov', (d) => expect(diaspora(d)).toBe(true));

  it.each(['2024-10-05', '2025-04-15', '2025-03-14', '2025-10-09', '2026-04-04'])('%s is not Yom Tov', (d) => expect(diaspora(d)).toBe(false));
});

describe('yomTov (Israel, one-day)', () => {
  it.each(['2024-10-24', '2025-04-13', '2025-04-19', '2025-06-02', '2025-10-07'])('%s is Yom Tov', (d) => expect(israel(d)).toBe(true));
  it.each(['2024-10-25', '2024-10-18', '2025-04-14', '2025-04-20', '2025-06-03'])('%s is not Yom Tov', (d) => expect(israel(d)).toBe(false));
});

describe('names', () => {
  it('names the holidays', () => {
    expect(yomTov('2024-10-03', false)).toBe('Rosh Hashanah');
    expect(yomTov('2024-10-12', false)).toBe('Yom Kippur');
    expect(yomTov('2024-10-25', false)).toBe('Simchat Torah');
    expect(yomTov('2025-06-02', false)).toBe('Shavuot');
    expect(yomTov('2025-04-19', false)).toBe('Pesach');
    expect(yomTov('2024-10-24', true)).toBe('Shemini Atzeret / Simchat Torah');
  });
});
