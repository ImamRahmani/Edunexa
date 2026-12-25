import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  ThrottlerLimitDetail,
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import { Request } from 'express';
import { AuthenticatedUser, JwtTokenPayload } from '../auth.types';

interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

/**
 * NAT-Safe Throttler Guard (ADR-007):
 * - Permintaan terautentikasi (JWT valid atau req.user) dibatasi per `userId` (120 req/menit).
 * - Permintaan publik (login/register/dll.) dibatasi per IP (membaca `req.ip` dari `trust proxy` Caddy).
 */
@Injectable()
export class NatSafeThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    const request = req as unknown as RequestWithUser;

    if (request.user?.id) {
      return `user:${request.user.id}`;
    }

    const userIdFromJwt = this.extractVerifiedUserId(request);
    if (userIdFromJwt) {
      return `user:${userIdFromJwt}`;
    }

    const ip = request.ip || request.socket?.remoteAddress || 'unknown';
    return `ip:${ip}`;
  }

  protected async throwThrottlingException(
    _context: ExecutionContext,
    _throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    throw new HttpException(
      {
        errorCode: 'TOO_MANY_REQUESTS',
        message: 'Terlalu banyak permintaan. Silakan tunggu beberapa saat lalu coba lagi.',
        fieldErrors: {},
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private extractVerifiedUserId(request: Request): string | null {
    const authHeader = request.headers?.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      return null;
    }

    const [scheme, token] = authHeader.trim().split(/\s+/);
    if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
      return null;
    }

    try {
      const secret = this.configService.get<string>('JWT_ACCESS_SECRET');
      if (!secret) {
        return null;
      }
      const payload = this.jwtService.verify<JwtTokenPayload>(token, { secret });
      if (payload.type === 'access' && typeof payload.sub === 'string' && payload.sub) {
        return payload.sub;
      }
      return null;
    } catch {
      return null;
    }
  }
}
