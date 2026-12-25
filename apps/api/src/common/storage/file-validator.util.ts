import * as path from 'node:path';

export const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (BR-005)
export const MAX_IMAGE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB (BR-005)

export type AllowedFileKind = 'pdf' | 'image';
export type ValidatedExtension = 'pdf' | 'jpg' | 'jpeg' | 'png';

export interface FileValidationResult {
  valid: boolean;
  extension?: ValidatedExtension;
  mimeType?: string;
  errorCode?: string;
  message?: string;
}

const PDF_MAGIC = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
const JPEG_MAGIC = Buffer.from([0xff, 0xd8, 0xff]);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function startsWithMagic(buffer: Buffer, signature: Buffer): boolean {
  if (buffer.length < signature.length) {
    return false;
  }
  return buffer.subarray(0, signature.length).equals(signature);
}

export function validateFileMagicBytes(
  kind: AllowedFileKind,
  buffer: Buffer,
  originalFilename: string,
): FileValidationResult {
  if (!buffer || buffer.length === 0) {
    return {
      valid: false,
      errorCode: 'EMPTY_FILE',
      message: 'Berkas kosong tidak dapat diunggah.',
    };
  }

  const ext = path.extname(originalFilename || '').toLowerCase().replace('.', '');

  if (kind === 'pdf') {
    if (ext !== 'pdf') {
      return {
        valid: false,
        errorCode: 'INVALID_FILE_TYPE',
        message: 'Modul materi wajib berformat .pdf.',
      };
    }
    if (buffer.length > MAX_PDF_SIZE_BYTES) {
      return {
        valid: false,
        errorCode: 'FILE_TOO_LARGE',
        message: 'Ukuran file PDF maksimal 10 MB.',
      };
    }
    if (!startsWithMagic(buffer, PDF_MAGIC)) {
      return {
        valid: false,
        errorCode: 'INVALID_FILE_SIGNATURE',
        message: 'Isi berkas bukan file PDF yang valid.',
      };
    }
    return { valid: true, extension: 'pdf', mimeType: 'application/pdf' };
  }

  // kind === 'image'
  if (ext !== 'jpg' && ext !== 'jpeg' && ext !== 'png') {
    return {
      valid: false,
      errorCode: 'INVALID_FILE_TYPE',
      message: 'Gambar soal/pembahasan wajib berformat .jpg, .jpeg, atau .png.',
    };
  }
  if (buffer.length > MAX_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      errorCode: 'FILE_TOO_LARGE',
      message: 'Ukuran gambar maksimal 2 MB.',
    };
  }

  if ((ext === 'jpg' || ext === 'jpeg') && startsWithMagic(buffer, JPEG_MAGIC)) {
    return { valid: true, extension: ext, mimeType: 'image/jpeg' };
  }
  if (ext === 'png' && startsWithMagic(buffer, PNG_MAGIC)) {
    return { valid: true, extension: 'png', mimeType: 'image/png' };
  }

  return {
    valid: false,
    errorCode: 'INVALID_FILE_SIGNATURE',
    message: 'Isi berkas tidak sesuai dengan format gambar yang diizinkan.',
  };
}

const SAFE_KEY_REGEX = /^[a-zA-Z0-9_-]+\.(pdf|jpg|jpeg|png)$/;

/**
 * Mencegah serangan path traversal pada storageKey.
 */
export function sanitizeStorageKey(storageKey: string): string {
  if (!storageKey || typeof storageKey !== 'string' || !SAFE_KEY_REGEX.test(storageKey)) {
    throw new Error('Kunci berkas penyimpanan tidak valid.');
  }
  return storageKey;
}
