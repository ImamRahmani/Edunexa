import { describe, expect, it } from 'vitest';
import {
  getLiveClassStatusBadgeVariant,
  isValidZoomUrlClient,
  validateLiveClassFormClient,
  type LiveClassFormValues,
} from './live-class-api';

const VALID_FORM: LiveClassFormValues = {
  programId: 'prog-en',
  title: 'Bedah Soal IELTS Reading',
  instructorName: 'Kak Rina',
  dateWita: '2026-12-27',
  startTimeWita: '19:00',
  endTimeWita: '20:30',
  zoomUrl: 'https://us02web.zoom.us/j/12345678901',
  meetingId: '123 4567 8901',
  passcode: 'EDU2026',
};

describe('live-class-api client validators (AC-026, BR-009)', () => {
  it('menerima URL Zoom HTTPS resmi dan menolak tautan non-Zoom / HTTP / domain palsu', () => {
    expect(isValidZoomUrlClient('https://zoom.us/j/123456789')).toBe(true);
    expect(isValidZoomUrlClient('https://us06web.zoom.us/j/987654321?pwd=xyz')).toBe(true);

    expect(isValidZoomUrlClient('http://zoom.us/j/123456789')).toBe(false);
    expect(isValidZoomUrlClient('https://meet.google.com/abc-defg-hij')).toBe(false);
    expect(isValidZoomUrlClient('https://evil-zoom.us/j/123456789')).toBe(false);
    expect(isValidZoomUrlClient('https://zoom.us/')).toBe(false);
  });

  it('lolos validasi saat seluruh kolom valid termasuk Meeting ID & Passcode kosong', () => {
    expect(validateLiveClassFormClient(VALID_FORM)).toEqual({});
    expect(
      validateLiveClassFormClient({
        ...VALID_FORM,
        meetingId: '',
        passcode: '',
      }),
    ).toEqual({});
  });

  it('menolak waktu selesai <= waktu mulai WITA dan tautan non-Zoom (AC-026)', () => {
    const errors = validateLiveClassFormClient({
      ...VALID_FORM,
      startTimeWita: '19:00',
      endTimeWita: '18:30',
      zoomUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
    });

    expect(errors.endTimeWita).toContain('lebih besar');
    expect(errors.zoomUrl).toContain('Zoom');

    const equalTimeErrors = validateLiveClassFormClient({
      ...VALID_FORM,
      startTimeWita: '19:00',
      endTimeWita: '19:00',
    });
    expect(equalTimeErrors.endTimeWita).toBeDefined();
  });

  it('memetakan status server Live Class ke varian StatusBadge dengan tepat', () => {
    expect(getLiveClassStatusBadgeVariant('LIVE')).toBe('live');
    expect(getLiveClassStatusBadgeVariant('JOINABLE')).toBe('success');
    expect(getLiveClassStatusBadgeVariant('UPCOMING')).toBe('warning');
    expect(getLiveClassStatusBadgeVariant('ARCHIVED')).toBe('neutral');
  });
});
