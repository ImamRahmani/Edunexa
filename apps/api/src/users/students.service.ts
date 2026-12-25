import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { ApproveStudentDto } from './dto/approve-student.dto';
import { ListStudentsQueryDto } from './dto/list-users-query.dto';
import { RejectStudentDto } from './dto/reject-student.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';
import { UpdateStudentProgramsDto } from './dto/update-student-programs.dto';

const BCRYPT_COST_FACTOR = 10;

const PROGRAM_SELECT = {
  id: true,
  slug: true,
  name: true,
  displayOrder: true,
} satisfies Prisma.ProgramSelect;

const STUDENT_INCLUDE = {
  requestedProgram: { select: PROGRAM_SELECT },
  studentPrograms: {
    include: { program: { select: PROGRAM_SELECT } },
    orderBy: { program: { displayOrder: 'asc' as const } },
  },
} satisfies Prisma.UserInclude;

type StudentRecord = Prisma.UserGetPayload<{ include: typeof STUDENT_INCLUDE }>;

export interface StudentItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  requestedProgram: { id: string; slug: string; name: string; displayOrder: number } | null;
  activePrograms: { id: string; slug: string; name: string; displayOrder: number }[];
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StudentsListResponse {
  items: StudentItem[];
  summary: {
    total: number;
    pending: number;
    active: number;
    rejected: number;
    deactivated: number;
  };
}

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListStudentsQueryDto): Promise<StudentsListResponse> {
    const where: Prisma.UserWhereInput = {
      role: UserRole.STUDENT,
      ...(query.status ? { status: query.status } : {}),
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search } },
              { email: { contains: query.search } },
            ],
          }
        : {}),
    };

    const [rows, grouped] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: STUDENT_INCLUDE,
        orderBy: [{ createdAt: 'desc' }],
      }),
      this.prisma.user.groupBy({
        by: ['status'],
        where: { role: UserRole.STUDENT },
        _count: { _all: true },
      }),
    ]);

    const summary = {
      total: 0,
      pending: 0,
      active: 0,
      rejected: 0,
      deactivated: 0,
    };

    for (const row of grouped) {
      const count = row._count._all;
      summary.total += count;
      if (row.status === UserStatus.PENDING) summary.pending = count;
      if (row.status === UserStatus.ACTIVE) summary.active = count;
      if (row.status === UserStatus.REJECTED) summary.rejected = count;
      if (row.status === UserStatus.DEACTIVATED) summary.deactivated = count;
    }

    return {
      items: rows.map((row) => this.formatStudent(row)),
      summary,
    };
  }

  async approve(
    id: string,
    dto: ApproveStudentDto,
  ): Promise<{ message: string; student: StudentItem }> {
    const target = await this.findStudentOrThrow(id);

    if (target.status !== UserStatus.PENDING && target.status !== UserStatus.REJECTED) {
      throw new BadRequestException({
        errorCode: 'INVALID_STATUS_TRANSITION',
        message: 'Hanya akun Murid berstatus Menunggu Persetujuan atau Ditolak yang dapat disetujui.',
        fieldErrors: {},
      });
    }

    await this.assertProgramsExist(dto.programIds);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.studentProgram.deleteMany({ where: { userId: id } });
      await tx.studentProgram.createMany({
        data: dto.programIds.map((programId) => ({ userId: id, programId })),
      });

      return tx.user.update({
        where: { id },
        data: {
          status: UserStatus.ACTIVE,
          rejectionReason: null,
        },
        include: STUDENT_INCLUDE,
      });
    });

    return {
      message: 'Akun Murid berhasil disetujui dan diaktifkan.',
      student: this.formatStudent(updated),
    };
  }

  async reject(
    id: string,
    dto: RejectStudentDto,
  ): Promise<{ message: string; student: StudentItem }> {
    const target = await this.findStudentOrThrow(id);

    if (target.status !== UserStatus.PENDING) {
      throw new BadRequestException({
        errorCode: 'INVALID_STATUS_TRANSITION',
        message: 'Hanya pendaftaran Murid berstatus Menunggu Persetujuan yang dapat ditolak.',
        fieldErrors: {},
      });
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        status: UserStatus.REJECTED,
        rejectionReason: dto.reason.trim(),
        tokenVersion: { increment: 1 },
      },
      include: STUDENT_INCLUDE,
    });

    return {
      message: 'Pendaftaran Murid berhasil ditolak.',
      student: this.formatStudent(updated),
    };
  }

  async updatePrograms(
    id: string,
    dto: UpdateStudentProgramsDto,
  ): Promise<{ message: string; student: StudentItem }> {
    const target = await this.findStudentOrThrow(id);

    if (target.status !== UserStatus.ACTIVE && target.status !== UserStatus.DEACTIVATED) {
      throw new BadRequestException({
        errorCode: 'INVALID_STATUS_TRANSITION',
        message:
          'Program aktif hanya dapat diubah untuk akun Murid yang sudah disetujui. Gunakan aksi Setujui terlebih dahulu.',
        fieldErrors: {},
      });
    }

    await this.assertProgramsExist(dto.programIds);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.studentProgram.deleteMany({ where: { userId: id } });
      await tx.studentProgram.createMany({
        data: dto.programIds.map((programId) => ({ userId: id, programId })),
      });

      return tx.user.findUniqueOrThrow({
        where: { id },
        include: STUDENT_INCLUDE,
      });
    });

    return {
      message: 'Daftar Program aktif Murid berhasil diperbarui.',
      student: this.formatStudent(updated),
    };
  }

  async updateStatus(
    id: string,
    dto: UpdateAccountStatusDto,
  ): Promise<{ message: string; student: StudentItem }> {
    const target = await this.findStudentOrThrow(id);

    if (target.status !== UserStatus.ACTIVE && target.status !== UserStatus.DEACTIVATED) {
      throw new BadRequestException({
        errorCode: 'INVALID_STATUS_TRANSITION',
        message:
          'Aksi nonaktifkan atau aktifkan kembali hanya berlaku untuk akun Murid yang sudah disetujui.',
        fieldErrors: {},
      });
    }

    const nextStatus = dto.status as UserStatus;
    if (nextStatus === UserStatus.ACTIVE) {
      const programCount = await this.prisma.studentProgram.count({ where: { userId: id } });
      if (programCount === 0) {
        throw new BadRequestException({
          errorCode: 'PROGRAMS_REQUIRED',
          message: 'Murid wajib memiliki minimal 1 Program aktif sebelum diaktifkan kembali.',
          fieldErrors: {},
        });
      }
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        status: nextStatus,
        // AC-004 & ADR-005: Naikkan tokenVersion saat dinonaktifkan agar forced kick-out instan
        ...(nextStatus === UserStatus.DEACTIVATED ? { tokenVersion: { increment: 1 } } : {}),
      },
      include: STUDENT_INCLUDE,
    });

    return {
      message:
        nextStatus === UserStatus.DEACTIVATED
          ? 'Akun Murid berhasil dinonaktifkan.'
          : 'Akun Murid berhasil diaktifkan kembali.',
      student: this.formatStudent(updated),
    };
  }

  async resetPassword(id: string, dto: ResetPasswordDto): Promise<{ message: string }> {
    await this.findStudentOrThrow(id);

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST_FACTOR);
    await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash,
        // AC-029 & ADR-005: Putus sesi lama secara instan setelah reset sandi
        tokenVersion: { increment: 1 },
      },
      select: { id: true },
    });

    return { message: 'Kata sandi Murid berhasil direset.' };
  }

  private async findStudentOrThrow(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, status: true },
    });

    if (!user || user.role !== UserRole.STUDENT) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'Akun Murid tidak ditemukan.',
        fieldErrors: {},
      });
    }

    return user;
  }

  private async assertProgramsExist(programIds: string[]): Promise<void> {
    const count = await this.prisma.program.count({
      where: { id: { in: programIds } },
    });
    if (count !== programIds.length) {
      throw new BadRequestException({
        errorCode: 'VALIDATION_ERROR',
        message: 'Satu atau lebih Program yang dipilih tidak ditemukan.',
        fieldErrors: {
          programIds: 'Pastikan seluruh Program yang dipilih valid.',
        },
      });
    }
  }

  private formatStudent(row: StudentRecord): StudentItem {
    return {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      phone: row.phone,
      status: row.status,
      requestedProgram: row.requestedProgram,
      activePrograms: row.studentPrograms.map((sp) => sp.program),
      rejectionReason: row.rejectionReason,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
