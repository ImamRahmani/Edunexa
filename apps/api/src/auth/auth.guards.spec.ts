import {
  ExecutionContext,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerStorage } from '@nestjs/throttler';
import { UserRole, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OwnershipGuard } from './guards/ownership.guard';
import { RolesGuard } from './guards/roles.guard';
import { NatSafeThrottlerGuard } from './rate-limit/nat-safe-throttler.guard';

const ACCESS_SECRET = 'test-access-secret-minimum-32-characters-long';

function createHttpContext(req: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({}),
    }),
    getHandler: () => jest.fn(),
    getClass: () => jest.fn(),
  } as unknown as ExecutionContext;
}

describe('Auth Guards & NAT-Safe Rate Limiting', () => {
  const jwtService = new JwtService({});
  const configService = {
    get: jest.fn((key: string) => (key === 'JWT_ACCESS_SECRET' ? ACCESS_SECRET : undefined)),
    getOrThrow: jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_SECRET') return ACCESS_SECRET;
      throw new Error(`Missing ${key}`);
    }),
  } as unknown as ConfigService;

  describe('JwtAuthGuard (Forced Kick-Out)', () => {
    let prismaMock: { user: { findUnique: jest.Mock } };
    let guard: JwtAuthGuard;

    beforeEach(() => {
      prismaMock = { user: { findUnique: jest.fn() } };
      guard = new JwtAuthGuard(
        jwtService,
        configService,
        prismaMock as unknown as PrismaService,
      );
    });

    it('meloloskan user ACTIVE dengan tokenVersion cocok dan menempelkan req.user', async () => {
      const token = await jwtService.signAsync(
        { sub: 'u-1', role: UserRole.STUDENT, tokenVersion: 1, type: 'access' },
        { secret: ACCESS_SECRET, expiresIn: '15m' },
      );

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-1',
        fullName: 'Murid Aktif',
        email: 'murid@example.com',
        phone: '081234567890',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      });

      const req: Record<string, unknown> = { headers: { authorization: `Bearer ${token}` } };
      await expect(guard.canActivate(createHttpContext(req))).resolves.toBe(true);
      expect(req.user).toMatchObject({ id: 'u-1', role: UserRole.STUDENT });
    });

    it('langsung menolak dengan 403 ACCOUNT_DEACTIVATED saat akun dinonaktifkan (AC-004)', async () => {
      const token = await jwtService.signAsync(
        { sub: 'u-1', role: UserRole.STUDENT, tokenVersion: 1, type: 'access' },
        { secret: ACCESS_SECRET, expiresIn: '15m' },
      );

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-1',
        fullName: 'Murid Nonaktif',
        email: 'murid@example.com',
        phone: '081234567890',
        role: UserRole.STUDENT,
        status: UserStatus.DEACTIVATED,
        tokenVersion: 2,
      });

      const req: Record<string, unknown> = { headers: { authorization: `Bearer ${token}` } };
      await expect(guard.canActivate(createHttpContext(req))).rejects.toThrow(ForbiddenException);
      try {
        await guard.canActivate(createHttpContext(req));
      } catch (err) {
        const res = (err as ForbiddenException).getResponse() as { errorCode: string };
        expect(res.errorCode).toBe('ACCOUNT_DEACTIVATED');
      }
    });

    it('langsung menolak dengan 401 SESSION_EXPIRED saat tokenVersion naik (reset sandi / logout)', async () => {
      const token = await jwtService.signAsync(
        { sub: 'u-1', role: UserRole.TENTOR, tokenVersion: 1, type: 'access' },
        { secret: ACCESS_SECRET, expiresIn: '15m' },
      );

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-1',
        fullName: 'Tentor',
        email: 'tentor@example.com',
        phone: null,
        role: UserRole.TENTOR,
        status: UserStatus.ACTIVE,
        tokenVersion: 2,
      });

      const req: Record<string, unknown> = { headers: { authorization: `Bearer ${token}` } };
      await expect(guard.canActivate(createHttpContext(req))).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('RolesGuard', () => {
    it('menolak Tentor pada endpoint khusus Admin', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue([UserRole.ADMIN]),
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);

      const req = { user: { id: 't-1', role: UserRole.TENTOR } };
      expect(() => guard.canActivate(createHttpContext(req))).toThrow(ForbiddenException);

      const adminReq = { user: { id: 'a-1', role: UserRole.ADMIN } };
      expect(guard.canActivate(createHttpContext(adminReq))).toBe(true);
    });
  });

  describe('OwnershipGuard', () => {
    it('meloloskan Admin, meloloskan Tentor pemilik, dan menolak Tentor bukan pemilik', async () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue({ resource: 'topic', paramName: 'id' }),
      } as unknown as Reflector;
      const prismaMock = {
        topic: { findUnique: jest.fn() },
      };
      const guard = new OwnershipGuard(reflector, prismaMock as unknown as PrismaService);

      // Admin selalu lolos
      await expect(
        guard.canActivate(
          createHttpContext({ user: { id: 'a-1', role: UserRole.ADMIN }, params: { id: 'top-1' } }),
        ),
      ).resolves.toBe(true);

      // Tentor pemilik lolos
      prismaMock.topic.findUnique.mockResolvedValue({ createdById: 't-1' });
      await expect(
        guard.canActivate(
          createHttpContext({ user: { id: 't-1', role: UserRole.TENTOR }, params: { id: 'top-1' } }),
        ),
      ).resolves.toBe(true);

      // Tentor bukan pemilik ditolak 403
      await expect(
        guard.canActivate(
          createHttpContext({ user: { id: 't-2', role: UserRole.TENTOR }, params: { id: 'top-1' } }),
        ),
      ).rejects.toThrow(ForbiddenException);

      // Data tidak ditemukan -> 404
      prismaMock.topic.findUnique.mockResolvedValue(null);
      await expect(
        guard.canActivate(
          createHttpContext({ user: { id: 't-1', role: UserRole.TENTOR }, params: { id: 'missing' } }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('NatSafeThrottlerGuard', () => {
    it('melacak berdasarkan userId untuk JWT valid dan IP untuk request publik / JWT palsu', async () => {
      const guard = new NatSafeThrottlerGuard(
        { throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }] },
        {} as ThrottlerStorage,
        new Reflector(),
        jwtService,
        configService,
      );

      const getTracker = (guard as unknown as {
        getTracker(req: Record<string, unknown>): Promise<string>;
      }).getTracker.bind(guard);

      const validToken = await jwtService.signAsync(
        { sub: 'student-99', role: UserRole.STUDENT, tokenVersion: 1, type: 'access' },
        { secret: ACCESS_SECRET, expiresIn: '15m' },
      );

      await expect(
        getTracker({ ip: '203.0.113.10', headers: { authorization: `Bearer ${validToken}` } }),
      ).resolves.toBe('user:student-99');

      // Token palsu tidak bisa memalsukan userId, fallback ke IP
      await expect(
        getTracker({ ip: '203.0.113.10', headers: { authorization: 'Bearer invalid.jwt.token' } }),
      ).resolves.toBe('ip:203.0.113.10');

      // Request publik dilacak per IP
      await expect(getTracker({ ip: '203.0.113.20', headers: {} })).resolves.toBe(
        'ip:203.0.113.20',
      );
    });
  });
});
