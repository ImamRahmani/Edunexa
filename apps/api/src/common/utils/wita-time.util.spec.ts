import {
  formatWitaDisplay,
  formatWitaIso,
  getWitaDayBoundsUtc,
  toWitaDateObject,
  toWitaDateString,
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
});
