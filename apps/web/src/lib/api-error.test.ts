import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { ApiError, parseApiError } from './api-error';

describe('parseApiError', () => {
  it('mem-parsing format error standar backend { errorCode, message, fieldErrors }', () => {
    const axiosErr = new AxiosError(
      'Bad Request',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 400,
        statusText: 'Bad Request',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: {
          errorCode: 'VALIDATION_ERROR',
          message: 'Data yang dikirim tidak valid.',
          fieldErrors: { email: 'Format email tidak valid.' },
        },
      },
    );

    const parsed = parseApiError(axiosErr);
    expect(parsed).toBeInstanceOf(ApiError);
    expect(parsed.status).toBe(400);
    expect(parsed.errorCode).toBe('VALIDATION_ERROR');
    expect(parsed.message).toBe('Data yang dikirim tidak valid.');
    expect(parsed.fieldErrors).toEqual({ email: 'Format email tidak valid.' });
  });

  it('mengembalikan pesan jaringan Bahasa Indonesia ketika tidak ada respons server', () => {
    const netErr = new AxiosError('Network Error', 'ERR_NETWORK');
    const parsed = parseApiError(netErr);
    expect(parsed.status).toBe(0);
    expect(parsed.errorCode).toBe('NETWORK_ERROR');
    expect(parsed.message).toContain('Tidak dapat terhubung ke server');
  });

  it('mengembalikan pesan timeout Bahasa Indonesia untuk ECONNABORTED', () => {
    const timeoutErr = new AxiosError('timeout', 'ECONNABORTED');
    const parsed = parseApiError(timeoutErr);
    expect(parsed.errorCode).toBe('REQUEST_TIMEOUT');
    expect(parsed.message).toContain('Waktu koneksi habis');
  });
});
