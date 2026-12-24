import { describe, expect, it } from 'vitest';
import { addDays, dayKey, diffDays, parseDayKey } from './dates';

describe('timezone', () => {
  it('runs in a DST-observing zone', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(new Date(2026, 6, 15).getTimezoneOffset());
  });
});

describe('dates', () => {
  it('dayKey uses local time', () => {
    expect(dayKey(new Date(2026, 5, 1, 23, 59))).toBe('2026-06-01');
    expect(dayKey(new Date(2026, 5, 2, 0, 1))).toBe('2026-06-02');
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('parseDayKey gives local midnight', () => {
    const d = parseDayKey('2026-03-08');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 8, 0]);
  });
  it('addDays crosses DST and boundaries', () => {
    expect(addDays('2026-03-07', 6)).toBe('2026-03-13');
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('diffDays is whole days across DST', () => {
    expect(diffDays('2026-03-07', '2026-03-09')).toBe(2);
    expect(diffDays('2026-10-31', '2026-11-02')).toBe(2);
    expect(diffDays('2026-12-31', '2026-01-01')).toBe(-364);
    expect(diffDays('2026-05-05', '2026-05-05')).toBe(0);
  });
});
