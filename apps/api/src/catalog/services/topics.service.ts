import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTopicDto, ListTopicsQueryDto, UpdateTopicDto } from '../dto/topic.dto';

const TOPIC_INCLUDE = {
  subject: {
    select: {
      id: true,
      name: true,
      programId: true,
      displayOrder: true,
      program: {
        select: { id: true, slug: true, name: true, displayOrder: true },
      },
    },
  },
  createdBy: {
    select: { id: true, fullName: true, role: true },
  },
  _count: {
    select: {
      videos: true,
      pdfModules: true,
      questions: true,
    },
  },
} satisfies Prisma.TopicInclude;

type TopicWithMeta = Prisma.TopicGetPayload<{ include: typeof TOPIC_INCLUDE }>;

@Injectable()
export class TopicsService {
  constructor(private readonly prisma: PrismaService) {}

  private serializeTopic(topic: TopicWithMeta, actor: AuthenticatedUser) {
    const videosCount = topic._count.videos;
    const pdfsCount = topic._count.pdfModules;
    const questionsCount = topic._count.questions;
    const totalLinked = videosCount + pdfsCount + questionsCount;

    const isOwnedByMe = topic.createdById === actor.id;
    const hasOwnershipAccess = actor.role === UserRole.ADMIN || isOwnedByMe;

    let deleteBlockedReason: string | null = null;
    if (!hasOwnershipAccess) {
      deleteBlockedReason = 'Hanya pembuat atau Admin yang dapat mengubah/menghapus topik ini.';
    } else if (totalLinked > 0) {
      deleteBlockedReason = this.buildRelationMessage(videosCount, pdfsCount, questionsCount);
    }

    return {
      id: topic.id,
      subjectId: topic.subjectId,
      title: topic.title,
      description: topic.description,
      displayOrder: topic.displayOrder,
      createdAt: topic.createdAt,
      updatedAt: topic.updatedAt,
      subject: topic.subject,
      createdBy: topic.createdBy,
      isOwnedByMe,
      canEdit: hasOwnershipAccess,
      canDelete: hasOwnershipAccess && totalLinked === 0,
      deleteBlockedReason,
      counts: {
        videos: videosCount,
        pdfModules: pdfsCount,
        questions: questionsCount,
        totalLinked,
      },
    };
  }

  private buildRelationMessage(videos: number, pdfModules: number, questions: number): string {
    const parts: string[] = [];
    if (videos > 0) parts.push(`${videos} Video`);
    if (pdfModules > 0) parts.push(`${pdfModules} PDF`);
    if (questions > 0) parts.push(`${questions} Soal`);
    return `Topik tidak dapat dihapus karena masih terhubung dengan ${parts.join(', ')}.`;
  }

  async findAll(query: ListTopicsQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.TopicWhereInput = {};
    if (query.subjectId) {
      where.subjectId = query.subjectId;
    } else if (query.programId) {
      where.subject = { programId: query.programId };
    }

    const topics = await this.prisma.topic.findMany({
      where,
      orderBy: [
        { subject: { program: { displayOrder: 'asc' } } },
        { subject: { displayOrder: 'asc' } },
        { displayOrder: 'asc' },
        { createdAt: 'asc' },
      ],
      include: TOPIC_INCLUDE,
    });

    return {
      topics: topics.map((topic) => this.serializeTopic(topic, actor)),
    };
  }

  async create(dto: CreateTopicDto, actor: AuthenticatedUser) {
    const subject = await this.prisma.subject.findUnique({ where: { id: dto.subjectId } });
    if (!subject) {
      throw new BadRequestException({
        errorCode: 'SUBJECT_NOT_FOUND',
        message: 'Mata pelajaran yang dipilih tidak ditemukan.',
        fieldErrors: { subjectId: 'Pilih mata pelajaran yang valid.' },
      });
    }

    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined) {
      const aggregate = await this.prisma.topic.aggregate({
        where: { subjectId: dto.subjectId },
        _max: { displayOrder: true },
      });
      displayOrder = (aggregate._max.displayOrder ?? 0) + 1;
    }

    const created = await this.prisma.topic.create({
      data: {
        subjectId: dto.subjectId,
        title: dto.title,
        description: dto.description || null,
        displayOrder,
        createdById: actor.id,
      },
      include: TOPIC_INCLUDE,
    });

    return {
      message: 'Bab/Topik berhasil ditambahkan.',
      topic: this.serializeTopic(created, actor),
    };
  }

  async update(id: string, dto: UpdateTopicDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.topic.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'TOPIC_NOT_FOUND',
        message: 'Bab/Topik tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (dto.subjectId && dto.subjectId !== existing.subjectId) {
      const subject = await this.prisma.subject.findUnique({ where: { id: dto.subjectId } });
      if (!subject) {
        throw new BadRequestException({
          errorCode: 'SUBJECT_NOT_FOUND',
          message: 'Mata pelajaran yang dipilih tidak ditemukan.',
          fieldErrors: { subjectId: 'Pilih mata pelajaran yang valid.' },
        });
      }
    }

    const updated = await this.prisma.topic.update({
      where: { id },
      data: {
        ...(dto.subjectId !== undefined ? { subjectId: dto.subjectId } : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined ? { description: dto.description || null } : {}),
        ...(dto.displayOrder !== undefined ? { displayOrder: dto.displayOrder } : {}),
      },
      include: TOPIC_INCLUDE,
    });

    return {
      message: 'Bab/Topik berhasil diperbarui.',
      topic: this.serializeTopic(updated, actor),
    };
  }

  /**
   * BR-005 & AC-022: Proteksi hapus Topik untuk SEMUA role (termasuk Admin)
   * apabila masih terdapat >= 1 Video, PDF, atau Soal terhubung.
   */
  async remove(id: string) {
    const existing = await this.prisma.topic.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            videos: true,
            pdfModules: true,
            questions: true,
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'TOPIC_NOT_FOUND',
        message: 'Bab/Topik tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const { videos, pdfModules, questions } = existing._count;
    if (videos > 0 || pdfModules > 0 || questions > 0) {
      throw new ConflictException({
        errorCode: 'TOPIC_HAS_RELATIONS',
        message: this.buildRelationMessage(videos, pdfModules, questions),
        fieldErrors: {},
      });
    }

    await this.prisma.topic.delete({ where: { id } });

    return {
      message: 'Bab/Topik berhasil dihapus.',
    };
  }
}
