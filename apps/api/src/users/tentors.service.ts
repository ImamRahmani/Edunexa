import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTentorDto } from './dto/create-tentor.dto';
import { ListTentorsQueryDto } from './dto/list-users-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';
import { UpdateTentorDto } from './dto/update-tentor.dto';

const BCRYPT_COST_FACTOR = 10;

const TENTOR_SELECT = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type TentorItem = Prisma.UserGetPayload<{ select: typeof TENTOR_SELECT }>;

export interface TentorsListResponse {
  items: TentorItem[];
  summary: {
    total: number;
    active: number;
    deactivated: number;
  };
}

@Injectable()
export class TentorsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListTentorsQueryDto): Promise<TentorsListResponse> {
    const where: Prisma.UserWhereInput = {
      role: UserRole.TENTOR,
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, grouped] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: TENTOR_SELECT,
        orderBy: [{ createdAt: 'desc' }],
      }),
      this.prisma.user.groupBy({
        by: ['status'],
        where: { role: UserRole.TENTOR },
        _count: { _all: true },
      }),
    ]);

    let active = 0;
    let deactivated = 0;
    for (const row of grouped) {
      if (row.status === UserStatus.ACTIVE) active = row._count._all;
      if (row.status === UserStatus.DEACTIVATED) deactivated = row._count._all;
    }

    return {
      items,
      summary: {
        total: active + deactivated,
        active,
        deactivated,
      },
    };
  }

  async create(dto: CreateTentorDto): Promise<{ message: string; tentor: TentorItem }> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException({
        errorCode: 'EMAIL_ALREADY_REGISTERED',
        message: 'Alamat email sudah digunakan oleh akun lain.',
        fieldErrors: { email: 'Alamat email ini sudah terdaftar.' },
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST_FACTOR);

    const tentor = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        phone: null,
        passwordHash,
        role: UserRole.TENTOR,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
      select: TENTOR_SELECT,
    });

    return {
      message: 'Akun Tentor berhasil dibuat.',
      tentor,
    };
  }

  async update(id: string, dto: UpdateTentorDto): Promise<{ message: string; tentor: TentorItem }> {
    if (dto.fullName === undefined && dto.email === undefined) {
      throw new BadRequestException({
        errorCode: 'VALIDATION_ERROR',
        message: 'Minimal satu kolom perubahan (nama lengkap atau email) harus diisi.',
        fieldErrors: {},
      });
    }

    const target = await this.findTentorOrThrow(id);

    const nextEmail = dto.email?.trim().toLowerCase();
    if (nextEmail && nextEmail !== target.email) {
      const duplicate = await this.prisma.user.findUnique({
        where: { email: nextEmail },
        select: { id: true },
      });
      if (duplicate) {
        throw new ConflictException({
          errorCode: 'EMAIL_ALREADY_REGISTERED',
          message: 'Alamat email sudah digunakan oleh akun lain.',
          fieldErrors: { email: 'Alamat email ini sudah terdaftar.' },
        });
      }
    }

    const tentor = await this.prisma.user.update({
      where: { id },
      data: {
        ...(dto.fullName !== undefined ? { fullName: dto.fullName.trim() } : {}),
        ...(nextEmail !== undefined ? { email: nextEmail } : {}),
      },
      select: TENTOR_SELECT,
    });

    return {
      message: 'Data akun Tentor berhasil diperbarui.',
      tentor,
    };
  }

  async updateStatus(
    id: string,
    dto: UpdateAccountStatusDto,
  ): Promise<{ message: string; tentor: TentorItem }> {
    await this.findTentorOrThrow(id);

    const nextStatus = dto.status as UserStatus;
    const tentor = await this.prisma.user.update({
      where: { id },
      data: {
        status: nextStatus,
        // Naikkan tokenVersion saat menonaktifkan agar sesi aktif langsung diputus (AC-027)
        ...(nextStatus === UserStatus.DEACTIVATED ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: TENTOR_SELECT,
    });

    return {
      message:
        nextStatus === UserStatus.DEACTIVATED
          ? 'Akun Tentor berhasil dinonaktifkan.'
          : 'Akun Tentor berhasil diaktifkan kembali.',
      tentor,
    };
  }

  async resetPassword(id: string, dto: ResetPasswordDto): Promise<{ message: string }> {
    await this.findTentorOrThrow(id);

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

    return { message: 'Kata sandi Tentor berhasil direset.' };
  }

  private async findTentorOrThrow(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, role: true, status: true },
    });

    if (!user || user.role !== UserRole.TENTOR) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'Akun Tentor tidak ditemukan.',
        fieldErrors: {},
      });
    }

    return user;
  }
}
