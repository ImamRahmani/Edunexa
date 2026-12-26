import { describe, expect, it } from 'vitest';
import {
  extractYoutubeVideoIdClient,
  formatFileSize,
  MAX_PDF_SIZE_BYTES,
  validatePdfFileClient,
} from './catalog-api';

describe('catalog-api client validators (AC-023)', () => {
  it('mengekstrak ID 11 karakter dari URL YouTube valid dan menolak tautan non-YouTube', () => {
    expect(extractYoutubeVideoIdClient('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(
      'dQw4w9WgXcQ',
    );
    expect(extractYoutubeVideoIdClient('https://youtu.be/abc_DEF-123')).toBe('abc_DEF-123');
    expect(extractYoutubeVideoIdClient('https://www.youtube.com/shorts/12345678901')).toBe(
      '12345678901',
    );
    expect(extractYoutubeVideoIdClient('https://vimeo.com/123456789')).toBeNull();
    expect(extractYoutubeVideoIdClient('https://youtube.com/watch?v=short')).toBeNull();
  });

  it('memvalidasi ekstensi .pdf dan batas ukuran 10 MB secara akurat', () => {
    expect(validatePdfFileClient(null)).toContain('.pdf');

    const docxFile = new File(['abc'], 'materi.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    expect(validatePdfFileClient(docxFile)).toContain('.pdf');

    const oversizeFile = {
      name: 'modul-besar.pdf',
      size: MAX_PDF_SIZE_BYTES + 1,
    } as File;
    expect(validatePdfFileClient(oversizeFile)).toContain('10 MB');

    const validFile = {
      name: 'modul-ielts.pdf',
      size: 512 * 1024,
    } as File;
    expect(validatePdfFileClient(validFile)).toBeNull();
  });

  it('memformat ukuran berkas ke B/KB/MB dengan rapi', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.00 MB');
  });
});
