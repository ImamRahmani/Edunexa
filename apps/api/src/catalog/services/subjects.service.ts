import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateSubjectDto,
  ListSubjectsQueryDto,
  UpdateSubjectDto,
} from '../dto/subject.dto';

@Injectable()
export class SubjectsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListSubjectsQueryDto) {
    const subjects = await this.prisma.subject.findMany({
      where: query.programId ? { programId: query.programId } : undefined,
      orderBy: [
        { program: { displayOrder: 'asc' } },
        { displayOrder: 'asc' },
        { name: 'asc' },
      ],
      include: {
        program: {
          select: { id: true, slug: true, name: true, displayOrder: true },
        },
        _count: {
          select: { topics: true },
        },
      },
    });

    return {
      subjects: subjects.map((s) => ({
        id: s.id,
        programId: s.programId,
        name: s.name,
        description: s.description,
        displayOrder: s.displayOrder,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        program: s.program,
        topicCount: s._count.topics,
      })),
    };
  }

  async create(dto: CreateSubjectDto) {
    const program = await this.prisma.program.findUnique({ where: { id: dto.programId } });
    if (!program) {
      throw new BadRequestException({
        errorCode: 'PROGRAM_NOT_FOUND',
        message: 'Program yang dipilih tidak ditemukan.',
        fieldErrors: { programId: 'Pilih program yang valid.' },
      });
    }

    const duplicate = await this.prisma.subject.findUnique({
      where: {
        programId_name: {
          programId: dto.programId,
          name: dto.name,
        },
      },
    });
    if (duplicate) {
      throw new ConflictException({
        errorCode: 'SUBJECT_NAME_EXISTS',
        message: 'Mata pelajaran dengan nama tersebut sudah ada pada program ini.',
        fieldErrors: { name: 'Nama mata pelajaran sudah terdaftar pada program ini.' },
      });
    }

    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined) {
      const aggregate = await this.prisma.subject.aggregate({
        where: { programId: dto.programId },
        _max: { displayOrder: true },
      });
      displayOrder = (aggregate._max.displayOrder ?? 0) + 1;
    }

    const created = await this.prisma.subject.create({
      data: {
        programId: dto.programId,
        name: dto.name,
        description: dto.description || null,
        displayOrder,
      },
      include: {
        program: {
          select: { id: true, slug: true, name: true, displayOrder: true },
        },
        _count: { select: { topics: true } },
      },
    });

    return {
      message: 'Mata pelajaran berhasil ditambahkan.',
      subject: {
        id: created.id,
        programId: created.programId,
        name: created.name,
        description: created.description,
        displayOrder: created.displayOrder,
        createdAt: created.createdAt,
        updatedAt: created.updatedAt,
        program: created.program,
        topicCount: created._count.topics,
      },
    };
  }

  async update(id: string, dto: UpdateSubjectDto) {
    const existing = await this.prisma.subject.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'SUBJECT_NOT_FOUND',
        message: 'Mata pelajaran tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const targetProgramId = dto.programId ?? existing.programId;
    const targetName = dto.name ?? existing.name;

    if (dto.programId && dto.programId !== existing.programId) {
      const program = await this.prisma.program.findUnique({ where: { id: dto.programId } });
      if (!program) {
        throw new BadRequestException({
          errorCode: 'PROGRAM_NOT_FOUND',
          message: 'Program yang dipilih tidak ditemukan.',
          fieldErrors: { programId: 'Pilih program yang valid.' },
        });
      }
    }

    if (targetProgramId !== existing.programId || targetName !== existing.name) {
      const duplicate = await this.prisma.subject.findUnique({
        where: {
          programId_name: {
            programId: targetProgramId,
            name: targetName,
          },
        },
      });
      if (duplicate && duplicate.id !== id) {
        throw new ConflictException({
          errorCode: 'SUBJECT_NAME_EXISTS',
          message: 'Mata pelajaran dengan nama tersebut sudah ada pada program ini.',
          fieldErrors: { name: 'Nama mata pelajaran sudah terdaftar pada program ini.' },
        });
      }
    }

    const updated = await this.prisma.subject.update({
      where: { id },
      data: {
        ...(dto.programId !== undefined ? { programId: dto.programId } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description || null } : {}),
        ...(dto.displayOrder !== undefined ? { displayOrder: dto.displayOrder } : {}),
      },
      include: {
        program: {
          select: { id: true, slug: true, name: true, displayOrder: true },
        },
        _count: { select: { topics: true } },
      },
    });

    return {
      message: 'Mata pelajaran berhasil diperbarui.',
      subject: {
        id: updated.id,
        programId: updated.programId,
        name: updated.name,
        description: updated.description,
        displayOrder: updated.displayOrder,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
        program: updated.program,
        topicCount: updated._count.topics,
      },
    };
  }

  async remove(id: string) {
    const existing = await this.prisma.subject.findUnique({
      where: { id },
      include: {
        _count: { select: { topics: true } },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'SUBJECT_NOT_FOUND',
        message: 'Mata pelajaran tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (existing._count.topics > 0) {
      throw new ConflictException({
        errorCode: 'SUBJECT_HAS_RELATIONS',
        message: `Mata pelajaran tidak dapat dihapus karena masih memiliki ${existing._count.topics} bab/topik terhubung.`,
        fieldErrors: {},
      });
    }

    await this.prisma.subject.delete({ where: { id } });

    return {
      message: 'Mata pelajaran berhasil dihapus.',
    };
  }
}
