/**
 * Utilitas konversi & batas waktu WITA (UTC+8 — tanpa DST).
 * Digunakan sebagai acuan tunggal untuk kuota harian kuis (reset 00:00 WITA),
 * riwayat percobaan, dan tampilan jadwal Live Class Zoom.
 */

export const WITA_OFFSET_HOURS = 8;
export const WITA_OFFSET_MS = WITA_OFFSET_HOURS * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DATE_STRING_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_STRING_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad3(n: number): string {
  return String(n).padStart(3, '0');
}

function assertValidDate(date: Date, label = 'tanggal'): void {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new Error(`Nilai ${label} tidak valid.`);
  }
}

/**
 * Mengembalikan string tanggal kalender WITA dalam format `YYYY-MM-DD`.
 * Contoh: `2026-12-25T15:59:59.999Z` -> `2026-12-25` (23:59:59 WITA)
 *         `2026-12-25T16:00:00.000Z` -> `2026-12-26` (00:00:00 WITA)
 */
export function toWitaDateString(utcDate: Date): string {
  assertValidDate(utcDate, 'utcDate');
  const shifted = new Date(utcDate.getTime() + WITA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  return `${year}-${month}-${day}`;
}

/**
 * Mengembalikan Date UTC tengah malam (`00:00:00.000Z`) yang merepresentasikan
 * tanggal kalender WITA untuk penyimpanan kolom Prisma `@db.Date` (`wita_date`).
 */
export function toWitaDateObject(utcDate: Date): Date {
  const dateStr = toWitaDateString(utcDate);
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/**
 * Mengembalikan rentang waktu UTC `[startUtc, endUtc)` untuk satu hari kalender WITA
 * (mulai `00:00:00.000 WITA` hingga tepat sebelum `00:00:00.000 WITA` hari berikutnya).
 */
export function getWitaDayBoundsUtc(witaDateStr: string): { startUtc: Date; endUtc: Date } {
  const match = DATE_STRING_REGEX.exec(witaDateStr);
  if (!match) {
    throw new Error(`Format tanggal WITA harus YYYY-MM-DD (diterima: "${witaDateStr}").`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    throw new Error(`Tanggal WITA tidak valid: "${witaDateStr}".`);
  }

  // 00:00:00 WITA = 16:00:00 UTC hari sebelumnya
  const startUtc = new Date(checkDate.getTime() - WITA_OFFSET_MS);
  const endUtc = new Date(startUtc.getTime() + DAY_MS);

  return { startUtc, endUtc };
}

/**
 * Mengembalikan waktu sekarang/tertentu dalam format ISO-8601 ber-offset `+08:00` (WITA).
 */
export function formatWitaIso(utcDate: Date): string {
  assertValidDate(utcDate, 'utcDate');
  const shifted = new Date(utcDate.getTime() + WITA_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = pad2(shifted.getUTCMonth() + 1);
  const d = pad2(shifted.getUTCDate());
  const hh = pad2(shifted.getUTCHours());
  const mm = pad2(shifted.getUTCMinutes());
  const ss = pad2(shifted.getUTCSeconds());
  const ms = pad3(shifted.getUTCMilliseconds());
  return `${y}-${m}-${d}T${hh}:${mm}:${ss}.${ms}+08:00`;
}

/**
 * Mengembalikan string tampilan ringkas berbahasa Indonesia dengan label WITA.
 * Contoh: `26 Des 2026, 00:00 WITA`
 */
const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatWitaDisplay(utcDate: Date): string {
  assertValidDate(utcDate, 'utcDate');
  const shifted = new Date(utcDate.getTime() + WITA_OFFSET_MS);
  const day = pad2(shifted.getUTCDate());
  const month = BULAN_ID[shifted.getUTCMonth()];
  const year = shifted.getUTCFullYear();
  const hh = pad2(shifted.getUTCHours());
  const mm = pad2(shifted.getUTCMinutes());
  return `${day} ${month} ${year}, ${hh}:${mm} WITA`;
}

/**
 * Mengonversi tanggal (`YYYY-MM-DD`) dan jam (`HH:mm`) dalam zona waktu WITA (UTC+8)
 * menjadi objek Date UTC untuk disimpan ke MySQL.
 */
export function parseWitaDateTimeToUtc(witaDateStr: string, witaTimeStr: string): Date {
  const dateMatch = DATE_STRING_REGEX.exec(witaDateStr.trim());
  if (!dateMatch) {
    throw new Error(`Format tanggal WITA harus YYYY-MM-DD (diterima: "${witaDateStr}").`);
  }

  const timeMatch = TIME_STRING_REGEX.exec(witaTimeStr.trim());
  if (!timeMatch) {
    throw new Error(`Format jam WITA harus HH:mm (diterima: "${witaTimeStr}").`);
  }

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    throw new Error(`Tanggal WITA tidak valid: "${witaDateStr}".`);
  }

  const witaAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  return new Date(witaAsUtcMs - WITA_OFFSET_MS);
}

/**
 * Mengembalikan jam WITA dalam format `HH:mm`.
 */
export function toWitaTimeString(utcDate: Date): string {
  assertValidDate(utcDate, 'utcDate');
  const shifted = new Date(utcDate.getTime() + WITA_OFFSET_MS);
  return `${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`;
}

/**
 * Mengembalikan tanggal tampilan Bahasa Indonesia dalam WITA.
 * Contoh: `26 Des 2026`
 */
export function formatWitaDateDisplay(utcDate: Date): string {
  assertValidDate(utcDate, 'utcDate');
  const shifted = new Date(utcDate.getTime() + WITA_OFFSET_MS);
  const day = pad2(shifted.getUTCDate());
  const month = BULAN_ID[shifted.getUTCMonth()];
  const year = shifted.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Mengembalikan rentang jam WITA.
 * Contoh: `19:00–20:00 WITA`
 */
export function formatWitaTimeRange(startUtc: Date, endUtc: Date): string {
  assertValidDate(startUtc, 'startUtc');
  assertValidDate(endUtc, 'endUtc');
  return `${toWitaTimeString(startUtc)}–${toWitaTimeString(endUtc)} WITA`;
}

/**
 * Mengembalikan jadwal lengkap tanggal & jam dalam WITA.
 * Contoh: `26 Des 2026, 19:00–20:00 WITA`
 */
export function formatWitaScheduleDisplay(startUtc: Date, endUtc: Date): string {
  assertValidDate(startUtc, 'startUtc');
  assertValidDate(endUtc, 'endUtc');
  const startDateStr = toWitaDateString(startUtc);
  const endDateStr = toWitaDateString(endUtc);
  if (startDateStr === endDateStr) {
    return `${formatWitaDateDisplay(startUtc)}, ${formatWitaTimeRange(startUtc, endUtc)}`;
  }
  return `${formatWitaDisplay(startUtc)} – ${formatWitaDisplay(endUtc)}`;
}
