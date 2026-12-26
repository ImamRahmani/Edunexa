import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProgramDto, UpdateProgramDto } from '../dto/program.dto';
import { slugifyProgramName } from '../utils/youtube.util';

@Injectable()
export class ProgramsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const programs = await this.prisma.program.findMany({
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            subjects: true,
            studentPrograms: true,
            quizPackages: true,
            liveClasses: true,
          },
        },
      },
    });

    return {
      programs: programs.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        description: p.description,
        displayOrder: p.displayOrder,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
        counts: {
          subjects: p._count.subjects,
          students: p._count.studentPrograms,
          quizPackages: p._count.quizPackages,
          liveClasses: p._count.liveClasses,
        },
      })),
    };
  }

  async create(dto: CreateProgramDto) {
    const slug = dto.slug || slugifyProgramName(dto.name);
    if (!slug) {
      throw new BadRequestException({
        errorCode: 'INVALID_SLUG',
        message: 'Slug program tidak valid.',
        fieldErrors: {
          name: 'Nama program harus mengandung huruf atau angka yang valid.',
        },
      });
    }

    const existing = await this.prisma.program.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException({
        errorCode: 'PROGRAM_SLUG_EXISTS',
        message: 'Program dengan slug tersebut sudah terdaftar.',
        fieldErrors: {
          [dto.slug ? 'slug' : 'name']: 'Program dengan nama/slug ini sudah ada.',
        },
      });
    }

    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined) {
      const aggregate = await this.prisma.program.aggregate({
        _max: { displayOrder: true },
      });
      displayOrder = (aggregate._max.displayOrder ?? 0) + 1;
    }

    const created = await this.prisma.program.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description || null,
        displayOrder,
      },
      include: {
        _count: {
          select: {
            subjects: true,
            studentPrograms: true,
            quizPackages: true,
            liveClasses: true,
          },
        },
      },
    });

    return {
      message: 'Program berhasil ditambahkan.',
      program: {
        id: created.id,
        slug: created.slug,
        name: created.name,
        description: created.description,
        displayOrder: created.displayOrder,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
        counts: {
          subjects: created._count.subjects,
          students: created._count.studentPrograms,
          quizPackages: created._count.quizPackages,
          liveClasses: created._count.liveClasses,
        },
      },
    };
  }

  async update(id: string, dto: UpdateProgramDto) {
    const existing = await this.prisma.program.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'PROGRAM_NOT_FOUND',
        message: 'Program tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const duplicate = await this.prisma.program.findUnique({ where: { slug: dto.slug } });
      if (duplicate) {
        throw new ConflictException({
          errorCode: 'PROGRAM_SLUG_EXISTS',
          message: 'Program dengan slug tersebut sudah terdaftar.',
          fieldErrors: { slug: 'Slug program ini sudah digunakan.' },
        });
      }
    }

    const updated = await this.prisma.program.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.description !== undefined ? { description: dto.description || null } : {}),
        ...(dto.displayOrder !== undefined ? { displayOrder: dto.displayOrder } : {}),
      },
      include: {
        _count: {
          select: {
            subjects: true,
            studentPrograms: true,
            quizPackages: true,
            liveClasses: true,
          },
        },
      },
    });

    return {
      message: 'Program berhasil diperbarui.',
      program: {
        id: updated.id,
        slug: updated.slug,
        name: updated.name,
        description: updated.description,
        displayOrder: updated.displayOrder,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
        counts: {
          subjects: updated._count.subjects,
          students: updated._count.studentPrograms,
          quizPackages: updated._count.quizPackages,
          liveClasses: updated._count.liveClasses,
        },
      },
    };
  }

  async remove(id: string) {
    const existing = await this.prisma.program.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            subjects: true,
            studentPrograms: true,
            quizPackages: true,
            liveClasses: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'PROGRAM_NOT_FOUND',
        message: 'Program tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const totalLinked =
      existing._count.subjects +
      existing._count.studentPrograms +
      existing._count.quizPackages +
      existing._count.liveClasses;

    if (totalLinked > 0) {
      throw new ConflictException({
        errorCode: 'PROGRAM_HAS_RELATIONS',
        message:
          'Program tidak dapat dihapus karena masih memiliki mata pelajaran, murid aktif, paket latihan, atau jadwal live class terhubung.',
        fieldErrors: {},
      });
    }

    await this.prisma.program.delete({ where: { id } });

    return {
      message: 'Program berhasil dihapus.',
    };
  }
}
