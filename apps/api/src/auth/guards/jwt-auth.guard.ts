import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, JwtTokenPayload } from '../auth.types';

interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException({
        errorCode: 'UNAUTHORIZED',
        message: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    let payload: JwtTokenPayload;
    try {
      const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
      payload = await this.jwtService.verifyAsync<JwtTokenPayload>(token, { secret });
    } catch {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Token sesi tidak valid. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    // ADR-005: Verifikasi status === ACTIVE & token_version via Primary Key lookup MySQL (< 1 ms)
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Akun tidak ditemukan. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    // Periksa DEACTIVATED lebih dulu sebelum tokenVersion agar forced kick-out (AC-004) akurat
    if (user.status === UserStatus.DEACTIVATED) {
      throw new ForbiddenException({
        errorCode: 'ACCOUNT_DEACTIVATED',
        message: 'Akun Anda telah dinonaktifkan oleh Admin. Silakan hubungi Admin Edunexa.',
        fieldErrors: {},
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException({
        errorCode: 'ACCOUNT_NOT_ACTIVE',
        message: 'Akun Anda belum aktif. Anda tidak memiliki akses ke fitur ini.',
        fieldErrors: {},
      });
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    request.user = user;
    return true;
  }

  private extractBearerToken(request: Request): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string') {
      return null;
    }
    const [scheme, token] = authHeader.trim().split(/\s+/);
    if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) {
      return null;
    }
    return token;
  }
}
