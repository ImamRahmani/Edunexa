import {
  formatWitaDateDisplay,
  formatWitaDisplay,
  formatWitaIso,
  formatWitaScheduleDisplay,
  formatWitaTimeRange,
  getWitaDayBoundsUtc,
  parseWitaDateTimeToUtc,
  toWitaDateObject,
  toWitaDateString,
  toWitaTimeString,
} from './wita-time.util';

describe('wita-time.util', () => {
  it('membedakan boundary 23:59:59.999 WITA dan 00:00:00.000 WITA hari berikutnya', () => {
    const beforeMidnightWita = new Date('2026-12-25T15:59:59.999Z');
    const exactMidnightWita = new Date('2026-12-25T16:00:00.000Z');

    expect(toWitaDateString(beforeMidnightWita)).toBe('2026-12-25');
    expect(toWitaDateString(exactMidnightWita)).toBe('2026-12-26');

    expect(formatWitaIso(beforeMidnightWita)).toBe('2026-12-25T23:59:59.999+08:00');
    expect(formatWitaIso(exactMidnightWita)).toBe('2026-12-26T00:00:00.000+08:00');
  });

  it('menangani pergantian tahun pada tengah malam WITA', () => {
    const newYearEveEndUtc = new Date('2026-12-31T15:59:59.999Z');
    const newYearWitaUtc = new Date('2026-12-31T16:00:00.000Z');

    expect(toWitaDateString(newYearEveEndUtc)).toBe('2026-12-31');
    expect(toWitaDateString(newYearWitaUtc)).toBe('2027-01-01');
  });

  it('mengembalikan Date UTC midnight untuk kolom Prisma wita_date (@db.Date)', () => {
    const result = toWitaDateObject(new Date('2026-12-25T16:30:00.000Z'));
    expect(result.toISOString()).toBe('2026-12-26T00:00:00.000Z');
  });

  it('menghitung rentang UTC [startUtc, endUtc) satu hari kalender WITA secara tepat', () => {
    const { startUtc, endUtc } = getWitaDayBoundsUtc('2026-12-26');

    expect(startUtc.toISOString()).toBe('2026-12-25T16:00:00.000Z');
    expect(endUtc.toISOString()).toBe('2026-12-26T16:00:00.000Z');
    expect(endUtc.getTime() - startUtc.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it('menolak format atau tanggal kalender WITA yang tidak valid', () => {
    expect(() => getWitaDayBoundsUtc('26-12-2026')).toThrow();
    expect(() => getWitaDayBoundsUtc('2026-02-30')).toThrow();
  });

  it('memformat tampilan waktu Bahasa Indonesia dengan label WITA', () => {
    expect(formatWitaDisplay(new Date('2026-12-25T11:00:00.000Z'))).toBe('25 Des 2026, 19:00 WITA');
  });

  it('mengonversi tanggal & jam WITA menjadi Date UTC dan memformat rentang WITA secara tepat', () => {
    const startUtc = parseWitaDateTimeToUtc('2026-12-26', '19:00');
    const endUtc = parseWitaDateTimeToUtc('2026-12-26', '20:00');

    expect(startUtc.toISOString()).toBe('2026-12-26T11:00:00.000Z');
    expect(endUtc.toISOString()).toBe('2026-12-26T12:00:00.000Z');
    expect(toWitaTimeString(startUtc)).toBe('19:00');
    expect(formatWitaDateDisplay(startUtc)).toBe('26 Des 2026');
    expect(formatWitaTimeRange(startUtc, endUtc)).toBe('19:00–20:00 WITA');
    expect(formatWitaScheduleDisplay(startUtc, endUtc)).toBe('26 Des 2026, 19:00–20:00 WITA');

    // Uji tanggal yang melintasi tengah malam UTC (01:00 WITA = 17:00 UTC hari sebelumnya)
    const earlyMorningUtc = parseWitaDateTimeToUtc('2026-12-26', '01:00');
    expect(earlyMorningUtc.toISOString()).toBe('2026-12-25T17:00:00.000Z');

    // Tolak format/tanggal tidak valid
    expect(() => parseWitaDateTimeToUtc('2026-02-30', '19:00')).toThrow();
    expect(() => parseWitaDateTimeToUtc('2026-12-26', '25:00')).toThrow();
  });
});
