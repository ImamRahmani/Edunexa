import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { JsonLoggerService } from '../logger/json-logger.service';

export interface StandardErrorResponse {
  errorCode: string;
  message: string;
  fieldErrors: Record<string, string>;
}

const DEFAULT_ERROR_MESSAGES: Record<number, { code: string; message: string }> = {
  [HttpStatus.BAD_REQUEST]: {
    code: 'BAD_REQUEST',
    message: 'Permintaan tidak valid. Periksa kembali data yang dikirim.',
  },
  [HttpStatus.UNAUTHORIZED]: {
    code: 'UNAUTHORIZED',
    message: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.',
  },
  [HttpStatus.FORBIDDEN]: {
    code: 'FORBIDDEN',
    message: 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.',
  },
  [HttpStatus.NOT_FOUND]: {
    code: 'NOT_FOUND',
    message: 'Data atau alamat yang diminta tidak ditemukan.',
  },
  [HttpStatus.CONFLICT]: {
    code: 'CONFLICT',
    message: 'Tindakan tidak dapat dilanjutkan karena konflik data.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Terlalu banyak permintaan. Silakan tunggu beberapa saat lalu coba lagi.',
  },
  [HttpStatus.PAYLOAD_TOO_LARGE]: {
    code: 'PAYLOAD_TOO_LARGE',
    message: 'Ukuran berkas melebihi batas maksimum yang diizinkan.',
  },
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const path = (req.originalUrl || req.url || '').split('?')[0];

    const { status, body } = this.normalize(exception);

    if (status >= 500) {
      const trace = exception instanceof Error ? exception.stack : undefined;
      this.logger.error(`${req.method} ${path} -> ${status} (${body.errorCode})`, trace, 'ExceptionFilter');
    }

    res.status(status).json(body);
  }

  private normalize(exception: unknown): { status: number; body: StandardErrorResponse } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const rawResponse = exception.getResponse();
      const fallback = DEFAULT_ERROR_MESSAGES[status] ?? {
        code: status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'HTTP_ERROR',
        message: 'Terjadi kesalahan pada server. Silakan coba lagi.',
      };

      if (typeof rawResponse === 'string') {
        return {
          status,
          body: { errorCode: fallback.code, message: rawResponse, fieldErrors: {} },
        };
      }

      if (typeof rawResponse === 'object' && rawResponse !== null) {
        const obj = rawResponse as Record<string, unknown>;
        const errorCode =
          typeof obj.errorCode === 'string' && obj.errorCode.trim()
            ? obj.errorCode
            : fallback.code;
        const rawMessage =
          typeof obj.message === 'string' && obj.message.trim()
            ? obj.message
            : Array.isArray(obj.message) && obj.message.length > 0
              ? String(obj.message[0])
              : fallback.message;
        const message =
          status === HttpStatus.NOT_FOUND && /^Cannot (GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD) /i.test(rawMessage)
            ? fallback.message
            : rawMessage;
        const fieldErrors =
          typeof obj.fieldErrors === 'object' && obj.fieldErrors !== null && !Array.isArray(obj.fieldErrors)
            ? (obj.fieldErrors as Record<string, string>)
            : {};

        return { status, body: { errorCode, message, fieldErrors } };
      }

      return { status, body: { errorCode: fallback.code, message: fallback.message, fieldErrors: {} } };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        return {
          status: HttpStatus.CONFLICT,
          body: {
            errorCode: 'DUPLICATE_ENTRY',
            message: 'Data dengan nilai tersebut sudah terdaftar.',
            fieldErrors: {},
          },
        };
      }
      if (exception.code === 'P2003') {
        return {
          status: HttpStatus.CONFLICT,
          body: {
            errorCode: 'RELATION_CONSTRAINT',
            message: 'Data tidak dapat diubah atau dihapus karena masih terhubung dengan data lain.',
            fieldErrors: {},
          },
        };
      }
      if (exception.code === 'P2025') {
        return {
          status: HttpStatus.NOT_FOUND,
          body: {
            errorCode: 'NOT_FOUND',
            message: 'Data yang diminta tidak ditemukan.',
            fieldErrors: {},
          },
        };
      }
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: {
        errorCode: 'INTERNAL_SERVER_ERROR',
        message: 'Terjadi kesalahan internal pada server. Silakan coba beberapa saat lagi.',
        fieldErrors: {},
      },
    };
  }
}
