import {
  formatWitaDateDisplay,
  formatWitaDisplay,
  formatWitaScheduleDisplay,
  formatWitaTimeRange,
  toWitaDateString,
  toWitaTimeString,
} from '../../common/utils/wita-time.util';

export const LIVE_CLASS_JOIN_WINDOW_MINUTES = 15;
export const LIVE_CLASS_JOIN_WINDOW_MS = LIVE_CLASS_JOIN_WINDOW_MINUTES * 60 * 1000;
export const JOIN_DISABLED_BEFORE_WINDOW_TEXT = 'Dibuka 15 menit sebelum mulai';

export type LiveClassStatus = 'UPCOMING' | 'JOINABLE' | 'LIVE' | 'ARCHIVED';

export interface ComputedLiveClassTiming {
  status: LiveClassStatus;
  statusLabel: string;
  canJoin: boolean;
  disabledReason: string | null;
  joinOpensAt: Date;
  joinOpensAtWita: string;
  dateWita: string;
  dateDisplayWita: string;
  startTimeWita: string;
  endTimeWita: string;
  timeRangeWita: string;
  scheduleDisplayWita: string;
  startAtWita: string;
  endAtWita: string;
}

/**
 * Validasi URL Zoom resmi (HTTPS, domain `zoom.us` atau `*.zoom.us`, path tidak kosong).
 * Mengembalikan URL yang sudah dibersihkan atau null jika tidak valid.
 */
export function validateZoomUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 500) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const isOfficialZoomHost = host === 'zoom.us' || host.endsWith('.zoom.us');
  if (!isOfficialZoomHost) {
    return null;
  }

  // Tolak domain kosong seperti https://zoom.us atau https://zoom.us/
  if (!parsed.pathname || parsed.pathname === '/' || parsed.pathname.trim().length <= 1) {
    return null;
  }

  return trimmed;
}

/**
 * Menghitung status otoritatif server untuk jadwal Live Class (BR-009, AC-019):
 * - UPCOMING : now < startAt - 15 menit (tombol Gabung nonaktif)
 * - JOINABLE : startAt - 15 menit <= now < startAt (tombol Gabung aktif)
 * - LIVE     : startAt <= now <= endAt (tombol Gabung aktif)
 * - ARCHIVED : now > endAt (otomatis pindah ke tab Selesai / Arsip)
 */
export function computeLiveClassTiming(
  startAt: Date,
  endAt: Date,
  nowUtc: Date = new Date(),
): ComputedLiveClassTiming {
  const nowMs = nowUtc.getTime();
  const startMs = startAt.getTime();
  const endMs = endAt.getTime();
  const joinOpensAt = new Date(startMs - LIVE_CLASS_JOIN_WINDOW_MS);
  const joinOpensMs = joinOpensAt.getTime();

  let status: LiveClassStatus;
  let statusLabel: string;
  let canJoin: boolean;
  let disabledReason: string | null;

  if (nowMs > endMs) {
    status = 'ARCHIVED';
    statusLabel = 'Selesai';
    canJoin = false;
    disabledReason = null;
  } else if (nowMs >= startMs) {
    status = 'LIVE';
    statusLabel = 'Sedang Berlangsung';
    canJoin = true;
    disabledReason = null;
  } else if (nowMs >= joinOpensMs) {
    status = 'JOINABLE';
    statusLabel = 'Dibuka';
    canJoin = true;
    disabledReason = null;
  } else {
    status = 'UPCOMING';
    statusLabel = 'Akan Datang';
    canJoin = false;
    disabledReason = JOIN_DISABLED_BEFORE_WINDOW_TEXT;
  }

  return {
    status,
    statusLabel,
    canJoin,
    disabledReason,
    joinOpensAt,
    joinOpensAtWita: formatWitaDisplay(joinOpensAt),
    dateWita: toWitaDateString(startAt),
    dateDisplayWita: formatWitaDateDisplay(startAt),
    startTimeWita: toWitaTimeString(startAt),
    endTimeWita: toWitaTimeString(endAt),
    timeRangeWita: formatWitaTimeRange(startAt, endAt),
    scheduleDisplayWita: formatWitaScheduleDisplay(startAt, endAt),
    startAtWita: formatWitaDisplay(startAt),
    endAtWita: formatWitaDisplay(endAt),
  };
}
