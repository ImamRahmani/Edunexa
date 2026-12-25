import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Request, Response } from 'express';
import { JsonLoggerService } from './json-logger.service';

@Injectable()
export class HttpLoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: JsonLoggerService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const start = Date.now();
    const path = (req.originalUrl || req.url || '').split('?')[0];

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.info(
            'HTTP request',
            {
              method: req.method,
              path,
              statusCode: res.statusCode,
              durationMs: Date.now() - start,
            },
            'HTTP',
          );
        },
        error: () => {
          this.logger.info(
            'HTTP request error',
            {
              method: req.method,
              path,
              statusCode: res.statusCode,
              durationMs: Date.now() - start,
            },
            'HTTP',
          );
        },
      }),
    );
  }
}
