import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptRecord {
  failures: number;
  windowStartedAt: number;
}

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 menit (ADR-007)

/**
 * NAT-Safe Login Failure Tracker per email (5 kali gagal / 15 menit, reset saat sukses).
 * Mencegah brute-force pada akun spesifik tanpa memblokir satu kelas di Wi-Fi/CGNAT yang sama.
 */
@Injectable()
export class LoginAttemptTrackerService {
  private readonly attempts = new Map<string, AttemptRecord>();

  assertNotBlocked(email: string, nowMs = Date.now()): void {
    const key = this.normalizeKey(email);
    const record = this.attempts.get(key);
    if (!record) {
      return;
    }

    if (nowMs - record.windowStartedAt >= WINDOW_MS) {
      this.attempts.delete(key);
      return;
    }

    if (record.failures >= MAX_FAILED_ATTEMPTS) {
      throw new HttpException(
        {
          errorCode: 'TOO_MANY_LOGIN_ATTEMPTS',
          message:
            'Terlalu banyak percobaan masuk yang gagal untuk email ini. Silakan coba lagi dalam 15 menit.',
          fieldErrors: {},
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  recordFailure(email: string, nowMs = Date.now()): number {
    const key = this.normalizeKey(email);
    const record = this.attempts.get(key);

    if (!record || nowMs - record.windowStartedAt >= WINDOW_MS) {
      this.attempts.set(key, { failures: 1, windowStartedAt: nowMs });
      this.pruneStale(nowMs);
      return 1;
    }

    record.failures += 1;
    this.attempts.set(key, record);
    return record.failures;
  }

  reset(email: string): void {
    this.attempts.delete(this.normalizeKey(email));
  }

  clearAll(): void {
    this.attempts.clear();
  }

  private normalizeKey(email: string): string {
    return email.trim().toLowerCase();
  }

  private pruneStale(nowMs: number): void {
    if (this.attempts.size <= 500) {
      return;
    }
    for (const [key, value] of this.attempts.entries()) {
      if (nowMs - value.windowStartedAt >= WINDOW_MS) {
        this.attempts.delete(key);
      }
    }
  }
}
