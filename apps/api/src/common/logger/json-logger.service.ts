import { Injectable, LoggerService } from '@nestjs/common';

const SENSITIVE_KEY_PATTERNS = [
  'password',
  'passwordhash',
  'password_hash',
  'token',
  'accesstoken',
  'refreshtoken',
  'authorization',
  'cookie',
  'secret',
];

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return SENSITIVE_KEY_PATTERNS.some((pattern) => normalized.includes(pattern));
}

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item, depth + 1));
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = isSensitiveKey(k) ? '[REDACTED]' : redactSensitiveData(v, depth + 1);
    }
    return out;
  }

  return value;
}

@Injectable()
export class JsonLoggerService implements LoggerService {
  private write(level: 'info' | 'warn' | 'error' | 'debug', message: unknown, context?: string, extra?: Record<string, unknown>): void {
    const entry: Record<string, unknown> = {
      timestampUtc: new Date().toISOString(),
      level,
      service: 'edunexa-api',
      ...(context ? { context } : {}),
      message: typeof message === 'string' ? message : redactSensitiveData(message),
      ...(extra ? (redactSensitiveData(extra) as Record<string, unknown>) : {}),
    };

    const line = `${JSON.stringify(entry)}\n`;
    if (level === 'error') {
      process.stderr.write(line);
    } else {
      process.stdout.write(line);
    }
  }

  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }

  info(message: string, meta?: Record<string, unknown>, context?: string): void {
    this.write('info', message, context, meta);
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    const extra = trace ? { trace } : undefined;
    this.write('error', message, context, extra);
  }

  debug(message: unknown, context?: string): void {
    if (process.env.NODE_ENV !== 'production') {
      this.write('debug', message, context);
    }
  }
}
