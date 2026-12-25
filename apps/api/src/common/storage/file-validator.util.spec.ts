import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_PDF_SIZE_BYTES,
  sanitizeStorageKey,
  validateFileMagicBytes,
} from './file-validator.util';

describe('file-validator.util', () => {
  const validPdfBuffer = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(64)]);
  const validJpegBuffer = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64)]);
  const validPngBuffer = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(64),
  ]);
  const fakeZipDocxBuffer = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(64)]);

  it('menerima file PDF, JPEG, dan PNG yang magic bytes & ukurannya valid', () => {
    expect(validateFileMagicBytes('pdf', validPdfBuffer, 'modul.pdf')).toMatchObject({
      valid: true,
      extension: 'pdf',
      mimeType: 'application/pdf',
    });
    expect(validateFileMagicBytes('image', validJpegBuffer, 'soal.JPG')).toMatchObject({
      valid: true,
      extension: 'jpg',
      mimeType: 'image/jpeg',
    });
    expect(validateFileMagicBytes('image', validPngBuffer, 'pembahasan.png')).toMatchObject({
      valid: true,
      extension: 'png',
      mimeType: 'image/png',
    });
  });

  it('menolak file docx/zip yang disamarkan menjadi .pdf', () => {
    const result = validateFileMagicBytes('pdf', fakeZipDocxBuffer, 'palsu.pdf');
    expect(result.valid).toBe(false);
    expect(result.errorCode).toBe('INVALID_FILE_SIGNATURE');
  });

  it('menolak file PDF > 10 MB dan gambar > 2 MB', () => {
    const oversizedPdf = Buffer.concat([
      Buffer.from('%PDF-1.7\n'),
      Buffer.alloc(MAX_PDF_SIZE_BYTES),
    ]);
    const oversizedImage = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      Buffer.alloc(MAX_IMAGE_SIZE_BYTES),
    ]);

    expect(validateFileMagicBytes('pdf', oversizedPdf, 'besar.pdf')).toMatchObject({
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
    });
    expect(validateFileMagicBytes('image', oversizedImage, 'besar.jpg')).toMatchObject({
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
    });
  });

  it('menolak ekstensi yang tidak diizinkan dan buffer kosong', () => {
    expect(validateFileMagicBytes('pdf', validPdfBuffer, 'modul.docx')).toMatchObject({
      valid: false,
      errorCode: 'INVALID_FILE_TYPE',
    });
    expect(validateFileMagicBytes('image', Buffer.alloc(0), 'kosong.png')).toMatchObject({
      valid: false,
      errorCode: 'EMPTY_FILE',
    });
  });

  it('mencegah path traversal pada storageKey', () => {
    expect(sanitizeStorageKey('550e8400-e29b-41d4-a716-446655440000.pdf')).toBe(
      '550e8400-e29b-41d4-a716-446655440000.pdf',
    );
    expect(() => sanitizeStorageKey('../secret.pdf')).toThrow();
    expect(() => sanitizeStorageKey('folder/file.png')).toThrow();
    expect(() => sanitizeStorageKey('..\\secret.jpg')).toThrow();
    expect(() => sanitizeStorageKey('evil.sh')).toThrow();
  });
});
