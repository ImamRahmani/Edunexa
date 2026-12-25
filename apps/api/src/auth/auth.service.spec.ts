import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { LoginAttemptTrackerService } from './rate-limit/login-attempt-tracker.service';

const PROGRAM_IELTS = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'ielts',
  name: 'IELTS',
  description: 'Program persiapan IELTS.',
  displayOrder: 5,
};

function createConfigMock(): ConfigService {
  const values: Record<string, string> = {
    JWT_ACCESS_SECRET: 'test-access-secret-minimum-32-characters-long',
    JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-characters-long',
    ADMIN_WHATSAPP_NUMBER: '6281234567890',
  };
  return {
    get: jest.fn((key: string) => values[key]),
    getOrThrow: jest.fn((key: string) => {
      if (!values[key]) throw new Error(`Missing ${key}`);
      return values[key];
    }),
  } as unknown as ConfigService;
}

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  let loginTracker: LoginAttemptTrackerService;
  let prismaMock: {
    program: { findMany: jest.Mock; findUnique: jest.Mock };
    user: { findUnique: jest.Mock; create: jest.Mock; update: jest.Mock };
  };

  beforeEach(() => {
    prismaMock = {
      program: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };
    jwtService = new JwtService({});
    loginTracker = new LoginAttemptTrackerService();
    service = new AuthService(
      prismaMock as unknown as PrismaService,
      jwtService,
      createConfigMock(),
      loginTracker,
    );
  });

  describe('getPublicPrograms', () => {
    it('mengembalikan daftar program terurut untuk MOB-02', async () => {
      prismaMock.program.findMany.mockResolvedValue([PROGRAM_IELTS]);
      const result = await service.getPublicPrograms();
      expect(result.items).toEqual([PROGRAM_IELTS]);
    });
  });

  describe('register', () => {
    it('mendaftarkan murid baru dengan status PENDING dan hash bcrypt cost 10', async () => {
      prismaMock.program.findUnique.mockResolvedValue({ id: PROGRAM_IELTS.id });
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockImplementation(async ({ data }) => ({
        id: 'user-new-1',
        ...data,
        rejectionReason: null,
        requestedProgram: PROGRAM_IELTS,
        studentPrograms: [],
      }));

      const result = await service.register({
        fullName: 'Budi Santoso',
        email: 'budi@example.com',
        phone: '081234567890',
        password: 'password123',
        requestedProgramId: PROGRAM_IELTS.id,
      });

      expect(result.user.status).toBe(UserStatus.PENDING);
      expect(result.user.role).toBe(UserRole.STUDENT);
      expect(result.adminWhatsappNumber).toBe('6281234567890');

      const createArg = prismaMock.user.create.mock.calls[0][0].data;
      expect(createArg.passwordHash).toMatch(/^\$2[ab]\$10\$/);
      expect(await bcrypt.compare('password123', createArg.passwordHash)).toBe(true);
    });

    it('menolak registrasi jika requestedProgramId tidak ditemukan', async () => {
      prismaMock.program.findUnique.mockResolvedValue(null);

      await expect(
        service.register({
          fullName: 'Budi',
          email: 'budi@example.com',
          phone: '081234567890',
          password: 'password123',
          requestedProgramId: PROGRAM_IELTS.id,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it.each([UserStatus.PENDING, UserStatus.ACTIVE, UserStatus.DEACTIVATED])(
      'menolak email duplikat dengan status %s (AC-002)',
      async (status) => {
        prismaMock.program.findUnique.mockResolvedValue({ id: PROGRAM_IELTS.id });
        prismaMock.user.findUnique.mockResolvedValue({
          id: 'existing-1',
          role: UserRole.STUDENT,
          status,
        });

        await expect(
          service.register({
            fullName: 'Budi',
            email: 'existing@example.com',
            phone: '081234567890',
            password: 'password123',
            requestedProgramId: PROGRAM_IELTS.id,
          }),
        ).rejects.toThrow(ConflictException);
      },
    );

    it('mengizinkan daftar ulang email berstatus REJECTED pada baris yang sama (BR-001, AC-002)', async () => {
      prismaMock.program.findUnique.mockResolvedValue({ id: PROGRAM_IELTS.id });
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'rejected-1',
        role: UserRole.STUDENT,
        status: UserStatus.REJECTED,
      });
      prismaMock.user.update.mockResolvedValue({
        id: 'rejected-1',
        fullName: 'Budi Daftar Ulang',
        email: 'rejected@example.com',
        phone: '081299998888',
        role: UserRole.STUDENT,
        status: UserStatus.PENDING,
        rejectionReason: null,
        tokenVersion: 2,
        requestedProgram: PROGRAM_IELTS,
        studentPrograms: [],
      });

      const result = await service.register({
        fullName: 'Budi Daftar Ulang',
        email: 'rejected@example.com',
        phone: '081299998888',
        password: 'newpassword123',
        requestedProgramId: PROGRAM_IELTS.id,
      });

      expect(result.user.status).toBe(UserStatus.PENDING);
      expect(result.user.rejectionReason).toBeNull();
      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'rejected-1' },
          data: expect.objectContaining({
            status: UserStatus.PENDING,
            rejectionReason: null,
            tokenVersion: { increment: 1 },
          }),
        }),
      );
    });
  });

  describe('login', () => {
    let validHash: string;

    beforeAll(async () => {
      validHash = await bcrypt.hash('secret1234', 10);
    });

    it('mengembalikan pesan generik jika kredensial salah dan memblokir setelah 5 gagal per email', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u1',
        email: 'salah@example.com',
        passwordHash: validHash,
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
        requestedProgram: null,
        studentPrograms: [],
      });

      for (let i = 0; i < 5; i++) {
        await expect(
          service.login({ email: 'salah@example.com', password: 'wrongpassword' }),
        ).rejects.toThrow(UnauthorizedException);
      }

      // Percobaan ke-6 diblokir 429
      try {
        await service.login({ email: 'salah@example.com', password: 'secret1234' });
        fail('Seharusnya melempar 429 TOO_MANY_REQUESTS');
      } catch (error) {
        expect(error).toBeInstanceOf(HttpException);
        expect((error as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      }

      // Email lain tidak ikut terblokir (NAT-safe)
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u2',
        fullName: 'Murid Lain',
        email: 'lain@example.com',
        phone: '081234567890',
        passwordHash: validHash,
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
        rejectionReason: null,
        requestedProgram: PROGRAM_IELTS,
        studentPrograms: [{ program: PROGRAM_IELTS }],
      });

      const otherResult = await service.login({
        email: 'lain@example.com',
        password: 'secret1234',
      });
      expect(otherResult.accountBlocked).toBe(false);
      expect(otherResult.accessToken).toBeTruthy();
    });

    it('mengembalikan respons status khusus tanpa JWT untuk Murid REJECTED (AC-003)', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'student-rej',
        fullName: 'Siti',
        email: 'siti@example.com',
        phone: '081234567890',
        passwordHash: validHash,
        role: UserRole.STUDENT,
        status: UserStatus.REJECTED,
        rejectionReason: 'Belum terdaftar sebagai peserta kelas aktif',
        tokenVersion: 1,
        requestedProgram: PROGRAM_IELTS,
        studentPrograms: [],
      });

      const res = await service.login({ email: 'siti@example.com', password: 'secret1234' });
      expect(res.accountBlocked).toBe(true);
      expect(res.accessToken).toBeNull();
      expect(res.refreshToken).toBeNull();
      expect(res.user.status).toBe(UserStatus.REJECTED);
      expect(res.user.rejectionReason).toBe('Belum terdaftar sebagai peserta kelas aktif');
      expect(res.adminWhatsappNumber).toBe('6281234567890');
    });

    it('menolak Tentor DEACTIVATED dengan 403 saat login (AC-027)', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'tentor-off',
        fullName: 'Pak Tentor',
        email: 'tentor@example.com',
        phone: null,
        passwordHash: validHash,
        role: UserRole.TENTOR,
        status: UserStatus.DEACTIVATED,
        rejectionReason: null,
        tokenVersion: 2,
        requestedProgram: null,
        studentPrograms: [],
      });

      await expect(
        service.login({ email: 'tentor@example.com', password: 'secret1234' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('refresh & logout', () => {
    it('menerbitkan token baru jika refresh token valid dan menolak jika tokenVersion berubah', async () => {
      const refreshToken = await jwtService.signAsync(
        { sub: 'u-active', role: UserRole.STUDENT, tokenVersion: 1, type: 'refresh' },
        { secret: 'test-refresh-secret-minimum-32-characters-long', expiresIn: '7d' },
      );

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-active',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      });

      const refreshed = await service.refresh({ refreshToken });
      expect(refreshed.accessToken).toBeTruthy();
      expect(refreshed.refreshToken).toBeTruthy();

      // Setelah logout / reset sandi (tokenVersion naik ke 2)
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-active',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 2,
      });

      await expect(service.refresh({ refreshToken })).rejects.toThrow(UnauthorizedException);
    });

    it('menolak refresh token jika akun telah dinonaktifkan (403 ACCOUNT_DEACTIVATED)', async () => {
      const refreshToken = await jwtService.signAsync(
        { sub: 'u-off', role: UserRole.STUDENT, tokenVersion: 1, type: 'refresh' },
        { secret: 'test-refresh-secret-minimum-32-characters-long', expiresIn: '7d' },
      );

      prismaMock.user.findUnique.mockResolvedValue({
        id: 'u-off',
        role: UserRole.STUDENT,
        status: UserStatus.DEACTIVATED,
        tokenVersion: 2,
      });

      await expect(service.refresh({ refreshToken })).rejects.toThrow(ForbiddenException);
    });
  });
});
