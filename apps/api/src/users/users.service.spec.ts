import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { DashboardService } from './dashboard.service';
import { StudentsService } from './students.service';
import { TentorsService } from './tentors.service';

const PROG_SMA = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'sma',
  name: 'SMA',
  displayOrder: 3,
};
const PROG_IELTS = {
  id: '22222222-2222-4222-8222-222222222222',
  slug: 'ielts',
  name: 'IELTS',
  displayOrder: 5,
};

describe('UsersModule Services (Tentors, Students, Dashboard)', () => {
  describe('TentorsService', () => {
    let service: TentorsService;
    let prismaMock: {
      user: {
        findMany: jest.Mock;
        groupBy: jest.Mock;
        findUnique: jest.Mock;
        create: jest.Mock;
        update: jest.Mock;
      };
    };

    beforeEach(() => {
      prismaMock = {
        user: {
          findMany: jest.fn(),
          groupBy: jest.fn(),
          findUnique: jest.fn(),
          create: jest.fn(),
          update: jest.fn(),
        },
      };
      service = new TentorsService(prismaMock as unknown as PrismaService);
    });

    it('membuat akun Tentor baru berstatus ACTIVE dengan hash bcrypt cost 10', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);
      prismaMock.user.create.mockImplementation(async ({ data }) => ({
        id: 'tentor-1',
        fullName: data.fullName,
        email: data.email,
        role: data.role,
        status: data.status,
        createdAt: new Date(),
        updatedAt: new Date(),
      }));

      const res = await service.create({
        fullName: 'Ibu Rina',
        email: 'rina@edunexa.id',
        password: 'password123',
      });

      expect(res.tentor.role).toBe(UserRole.TENTOR);
      expect(res.tentor.status).toBe(UserStatus.ACTIVE);
      const createData = prismaMock.user.create.mock.calls[0][0].data;
      expect(createData.passwordHash).toMatch(/^\$2[ab]\$10\$/);
      expect(await bcrypt.compare('password123', createData.passwordHash)).toBe(true);
    });

    it('menolak pembuatan Tentor dengan email duplikat (409)', async () => {
      prismaMock.user.findUnique.mockResolvedValue({ id: 'u-dup' });
      await expect(
        service.create({ fullName: 'Dup', email: 'dup@edunexa.id', password: 'password123' }),
      ).rejects.toThrow(ConflictException);
    });

    it('menaikkan tokenVersion saat menonaktifkan Tentor dan saat reset kata sandi', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'tentor-1',
        email: 'rina@edunexa.id',
        role: UserRole.TENTOR,
        status: UserStatus.ACTIVE,
      });
      prismaMock.user.update.mockResolvedValue({
        id: 'tentor-1',
        fullName: 'Ibu Rina',
        email: 'rina@edunexa.id',
        role: UserRole.TENTOR,
        status: UserStatus.DEACTIVATED,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await service.updateStatus('tentor-1', { status: 'DEACTIVATED' });
      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'tentor-1' },
          data: expect.objectContaining({
            status: UserStatus.DEACTIVATED,
            tokenVersion: { increment: 1 },
          }),
        }),
      );

      await service.resetPassword('tentor-1', { newPassword: 'newpassword123' });
      const resetArg = prismaMock.user.update.mock.calls[1][0].data;
      expect(resetArg.tokenVersion).toEqual({ increment: 1 });
      expect(await bcrypt.compare('newpassword123', resetArg.passwordHash)).toBe(true);
    });
  });

  describe('StudentsService', () => {
    let service: StudentsService;
    let prismaMock: {
      user: { findUnique: jest.Mock; findUniqueOrThrow: jest.Mock; update: jest.Mock };
      program: { count: jest.Mock };
      studentProgram: { deleteMany: jest.Mock; createMany: jest.Mock; count: jest.Mock };
      $transaction: jest.Mock;
    };

    beforeEach(() => {
      prismaMock = {
        user: {
          findUnique: jest.fn(),
          findUniqueOrThrow: jest.fn(),
          update: jest.fn(),
        },
        program: { count: jest.fn() },
        studentProgram: {
          deleteMany: jest.fn(),
          createMany: jest.fn(),
          count: jest.fn(),
        },
        $transaction: jest.fn(),
      };
      prismaMock.$transaction.mockImplementation(async (fn) => fn(prismaMock));
      service = new StudentsService(prismaMock as unknown as PrismaService);
    });

    it('menyetujui murid dengan multi-program (AC-028)', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'st-1',
        role: UserRole.STUDENT,
        status: UserStatus.PENDING,
      });
      prismaMock.program.count.mockResolvedValue(2);
      prismaMock.user.update.mockResolvedValue({
        id: 'st-1',
        fullName: 'Murid 1',
        email: 'm1@example.com',
        phone: '081234567890',
        status: UserStatus.ACTIVE,
        requestedProgram: PROG_SMA,
        studentPrograms: [{ program: PROG_SMA }, { program: PROG_IELTS }],
        rejectionReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await service.approve('st-1', { programIds: [PROG_SMA.id, PROG_IELTS.id] });
      expect(res.student.status).toBe(UserStatus.ACTIVE);
      expect(res.student.activePrograms).toHaveLength(2);
      expect(prismaMock.studentProgram.createMany).toHaveBeenCalledWith({
        data: [
          { userId: 'st-1', programId: PROG_SMA.id },
          { userId: 'st-1', programId: PROG_IELTS.id },
        ],
      });
    });

    it('menolak perubahan status jika target bukan akun Murid (404)', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'admin-1',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
      });

      await expect(service.reject('admin-1', { reason: 'Bukan murid aktif' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('menolak aksi reject untuk murid yang sudah ACTIVE (400)', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'st-active',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
      });

      await expect(
        service.reject('st-active', { reason: 'Alasan tidak berlaku untuk aktif' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('menaikkan tokenVersion saat menonaktifkan murid aktif (AC-004)', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'st-active',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
      });
      prismaMock.user.update.mockResolvedValue({
        id: 'st-active',
        fullName: 'Murid Aktif',
        email: 'aktif@example.com',
        phone: '081234567890',
        status: UserStatus.DEACTIVATED,
        requestedProgram: PROG_SMA,
        studentPrograms: [{ program: PROG_SMA }],
        rejectionReason: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const res = await service.updateStatus('st-active', { status: 'DEACTIVATED' });
      expect(res.student.status).toBe(UserStatus.DEACTIVATED);
      expect(prismaMock.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: UserStatus.DEACTIVATED,
            tokenVersion: { increment: 1 },
          }),
        }),
      );
    });
  });

  describe('DashboardService (NFR-005 Privasi)', () => {
    it('memisahkan metrik Admin vs Tentor tanpa query data Murid bagi Tentor', async () => {
      const prismaMock = {
        user: { count: jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(12) },
        video: { count: jest.fn().mockResolvedValue(5) },
        pdfModule: { count: jest.fn().mockResolvedValue(4) },
        question: { count: jest.fn().mockResolvedValue(20) },
        liveClass: { count: jest.fn().mockResolvedValue(2) },
      };

      const service = new DashboardService(prismaMock as unknown as PrismaService);

      const adminDash = await service.getSummary({
        id: 'admin-1',
        fullName: 'Admin',
        email: 'admin@edunexa.id',
        phone: null,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      });
      expect(adminDash.role).toBe('ADMIN');
      if (adminDash.role === 'ADMIN') {
        expect(adminDash.metrics).toEqual({
          pendingStudentsCount: 3,
          activeStudentsCount: 12,
          publishedMaterialsCount: 9,
          upcomingLiveClassesCount: 2,
        });
      }

      prismaMock.user.count.mockClear();

      const tentorDash = await service.getSummary({
        id: 'tentor-1',
        fullName: 'Tentor',
        email: 'tentor@edunexa.id',
        phone: null,
        role: UserRole.TENTOR,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      });
      expect(tentorDash.role).toBe('TENTOR');
      expect(prismaMock.user.count).not.toHaveBeenCalled();
      if (tentorDash.role === 'TENTOR') {
        expect(tentorDash.metrics).toEqual({
          myMaterialsCount: 9,
          myQuestionsCount: 20,
          upcomingLiveClassesCount: 2,
        });
      }
    });
  });
});
