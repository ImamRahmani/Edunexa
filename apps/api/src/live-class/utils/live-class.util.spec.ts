import { parseWitaDateTimeToUtc } from '../../common/utils/wita-time.util';
import {
  computeLiveClassTiming,
  JOIN_DISABLED_BEFORE_WINDOW_TEXT,
  validateZoomUrl,
} from './live-class.util';

describe('live-class.util (BR-009, AC-019, AC-026)', () => {
  describe('validateZoomUrl', () => {
    it('menerima tautan Zoom HTTPS resmi (zoom.us dan subdomain *.zoom.us)', () => {
      expect(validateZoomUrl('https://zoom.us/j/12345678901')).toBe(
        'https://zoom.us/j/12345678901',
      );
      expect(validateZoomUrl('https://us02web.zoom.us/j/98765432109?pwd=abc')).toBe(
        'https://us02web.zoom.us/j/98765432109?pwd=abc',
      );
      expect(validateZoomUrl('  https://edunexa.zoom.us/my/kelas-ielts  ')).toBe(
        'https://edunexa.zoom.us/my/kelas-ielts',
      );
    });

    it('menolak tautan non-Zoom, HTTP non-HTTPS, domain palsu, atau root kosong', () => {
      expect(validateZoomUrl('http://us02web.zoom.us/j/123456')).toBeNull();
      expect(validateZoomUrl('https://meet.google.com/abc-defg-hij')).toBeNull();
      expect(validateZoomUrl('https://evil-zoom.us/j/123456')).toBeNull();
      expect(validateZoomUrl('https://zoom.us.evil.com/j/123456')).toBeNull();
      expect(validateZoomUrl('https://zoom.us/')).toBeNull();
      expect(validateZoomUrl('bukan-url')).toBeNull();
      expect(validateZoomUrl('')).toBeNull();
    });
  });

  describe('computeLiveClassTiming (boundary H-16 mnt, H-15 mnt, LIVE, selesai)', () => {
    // Jadwal 19:00–20:00 WITA (11:00–12:00 UTC)
    const startAt = parseWitaDateTimeToUtc('2026-12-26', '19:00');
    const endAt = parseWitaDateTimeToUtc('2026-12-26', '20:00');

    it('H-16 menit (18:44 WITA) berstatus UPCOMING dan tombol Gabung nonaktif', () => {
      const nowHMinus16 = parseWitaDateTimeToUtc('2026-12-26', '18:44');
      const result = computeLiveClassTiming(startAt, endAt, nowHMinus16);

      expect(result.status).toBe('UPCOMING');
      expect(result.statusLabel).toBe('Akan Datang');
      expect(result.canJoin).toBe(false);
      expect(result.disabledReason).toBe(JOIN_DISABLED_BEFORE_WINDOW_TEXT);
      expect(result.timeRangeWita).toBe('19:00–20:00 WITA');
      expect(result.scheduleDisplayWita).toBe('26 Des 2026, 19:00–20:00 WITA');
    });

    it('tepat H-15 menit (18:45 WITA) berstatus JOINABLE dan tombol Gabung aktif', () => {
      const nowHMinus15 = parseWitaDateTimeToUtc('2026-12-26', '18:45');
      const result = computeLiveClassTiming(startAt, endAt, nowHMinus15);

      expect(result.status).toBe('JOINABLE');
      expect(result.statusLabel).toBe('Dibuka');
      expect(result.canJoin).toBe(true);
      expect(result.disabledReason).toBeNull();
    });

    it('saat mulai (19:00 WITA) hingga tepat selesai (20:00 WITA) berstatus LIVE dan tombol aktif', () => {
      const atStart = computeLiveClassTiming(startAt, endAt, startAt);
      expect(atStart.status).toBe('LIVE');
      expect(atStart.statusLabel).toBe('Sedang Berlangsung');
      expect(atStart.canJoin).toBe(true);

      const atMid = computeLiveClassTiming(
        startAt,
        endAt,
        parseWitaDateTimeToUtc('2026-12-26', '19:30'),
      );
      expect(atMid.status).toBe('LIVE');
      expect(atMid.canJoin).toBe(true);

      const atEnd = computeLiveClassTiming(startAt, endAt, endAt);
      expect(atEnd.status).toBe('LIVE');
      expect(atEnd.canJoin).toBe(true);
    });

    it('setelah melewati waktu selesai (20:01 WITA) otomatis berstatus ARCHIVED dan tombol nonaktif', () => {
      const afterEnd = parseWitaDateTimeToUtc('2026-12-26', '20:01');
      const result = computeLiveClassTiming(startAt, endAt, afterEnd);

      expect(result.status).toBe('ARCHIVED');
      expect(result.statusLabel).toBe('Selesai');
      expect(result.canJoin).toBe(false);
      expect(result.disabledReason).toBeNull();
    });
  });
});
