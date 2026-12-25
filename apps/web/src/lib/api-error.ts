import axios from 'axios';

export interface ApiErrorPayload {
  errorCode: string;
  message: string;
  fieldErrors: Record<string, string>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly errorCode: string;
  readonly fieldErrors: Record<string, string>;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = payload.errorCode;
    this.fieldErrors = payload.fieldErrors;
  }
}

export function parseApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const status = error.response?.status ?? 0;
    const data = error.response?.data as Partial<ApiErrorPayload> | undefined;

    if (data && typeof data === 'object') {
      const errorCode =
        typeof data.errorCode === 'string' && data.errorCode.trim()
          ? data.errorCode
          : status >= 500
            ? 'INTERNAL_SERVER_ERROR'
            : 'HTTP_ERROR';
      const message =
        typeof data.message === 'string' && data.message.trim()
          ? data.message
          : 'Permintaan tidak dapat diproses. Silakan coba lagi.';
      const fieldErrors =
        data.fieldErrors && typeof data.fieldErrors === 'object' && !Array.isArray(data.fieldErrors)
          ? (data.fieldErrors as Record<string, string>)
          : {};

      return new ApiError(status, { errorCode, message, fieldErrors });
    }

    if (error.code === 'ECONNABORTED') {
      return new ApiError(0, {
        errorCode: 'REQUEST_TIMEOUT',
        message: 'Waktu koneksi habis. Periksa jaringan Anda lalu coba lagi.',
        fieldErrors: {},
      });
    }

    if (!error.response) {
      return new ApiError(0, {
        errorCode: 'NETWORK_ERROR',
        message: 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.',
        fieldErrors: {},
      });
    }
  }

  return new ApiError(0, {
    errorCode: 'UNKNOWN_ERROR',
    message: 'Terjadi kesalahan tak terduga. Silakan coba beberapa saat lagi.',
    fieldErrors: {},
  });
}
