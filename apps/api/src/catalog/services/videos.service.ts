import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, Prisma, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateVideoDto, ListMaterialsQueryDto, UpdateVideoDto } from '../dto/video.dto';
import { buildYoutubeThumbnailUrl, parseYoutubeUrlOrThrow } from '../utils/youtube.util';

const VIDEO_INCLUDE = {
  topic: {
    select: {
      id: true,
      title: true,
      subjectId: true,
      subject: {
        select: {
          id: true,
          name: true,
          programId: true,
          program: { select: { id: true, slug: true, name: true } },
        },
      },
    },
  },
  createdBy: {
    select: { id: true, fullName: true, role: true },
  },
} satisfies Prisma.VideoInclude;

type VideoWithMeta = Prisma.VideoGetPayload<{ include: typeof VIDEO_INCLUDE }>;

@Injectable()
export class VideosService {
  constructor(private readonly prisma: PrismaService) {}

  private serializeVideo(video: VideoWithMeta, actor: AuthenticatedUser) {
    const isOwnedByMe = video.createdById === actor.id;
    const canManage = actor.role === UserRole.ADMIN || isOwnedByMe;

    return {
      id: video.id,
      topicId: video.topicId,
      title: video.title,
      youtubeUrl: video.youtubeUrl,
      youtubeVideoId: video.youtubeVideoId,
      thumbnailUrl: buildYoutubeThumbnailUrl(video.youtubeVideoId),
      status: video.status,
      displayOrder: video.displayOrder,
      createdAt: video.createdAt,
      updatedAt: video.updatedAt,
      topic: video.topic,
      createdBy: video.createdBy,
      isOwnedByMe,
      canEdit: canManage,
      canDelete: canManage,
    };
  }

  async findAll(query: ListMaterialsQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.VideoWhereInput = {};
    if (query.topicId) {
      where.topicId = query.topicId;
    } else if (query.subjectId) {
      where.topic = { subjectId: query.subjectId };
    } else if (query.programId) {
      where.topic = { subject: { programId: query.programId } };
    }
    if (query.status) {
      where.status = query.status;
    }

    const videos = await this.prisma.video.findMany({
      where,
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
      include: VIDEO_INCLUDE,
    });

    return {
      videos: videos.map((video) => this.serializeVideo(video, actor)),
    };
  }

  async create(dto: CreateVideoDto, actor: AuthenticatedUser) {
    const { normalizedUrl, youtubeVideoId } = parseYoutubeUrlOrThrow(dto.youtubeUrl);

    const topic = await this.prisma.topic.findUnique({ where: { id: dto.topicId } });
    if (!topic) {
      throw new BadRequestException({
        errorCode: 'TOPIC_NOT_FOUND',
        message: 'Bab/Topik yang dipilih tidak ditemukan.',
        fieldErrors: { topicId: 'Pilih bab/topik yang valid.' },
      });
    }

    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined) {
      const aggregate = await this.prisma.video.aggregate({
        where: { topicId: dto.topicId },
        _max: { displayOrder: true },
      });
      displayOrder = (aggregate._max.displayOrder ?? 0) + 1;
    }

    const created = await this.prisma.video.create({
      data: {
        topicId: dto.topicId,
        title: dto.title,
        youtubeUrl: normalizedUrl,
        youtubeVideoId,
        status: dto.status ?? ContentStatus.DRAFT,
        displayOrder,
        createdById: actor.id,
      },
      include: VIDEO_INCLUDE,
    });

    return {
      message: 'Video YouTube berhasil ditambahkan.',
      video: this.serializeVideo(created, actor),
    };
  }

  async update(id: string, dto: UpdateVideoDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.video.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'VIDEO_NOT_FOUND',
        message: 'Video tidak ditemukan.',
        fieldErrors: {},
      });
    }

    let youtubeFields: { youtubeUrl: string; youtubeVideoId: string } | undefined;
    if (dto.youtubeUrl !== undefined) {
      const parsed = parseYoutubeUrlOrThrow(dto.youtubeUrl);
      youtubeFields = {
        youtubeUrl: parsed.normalizedUrl,
        youtubeVideoId: parsed.youtubeVideoId,
      };
    }

    if (dto.topicId && dto.topicId !== existing.topicId) {
      const topic = await this.prisma.topic.findUnique({ where: { id: dto.topicId } });
      if (!topic) {
        throw new BadRequestException({
          errorCode: 'TOPIC_NOT_FOUND',
          message: 'Bab/Topik yang dipilih tidak ditemukan.',
          fieldErrors: { topicId: 'Pilih bab/topik yang valid.' },
        });
      }
    }

    const updated = await this.prisma.video.update({
      where: { id },
      data: {
        ...(dto.topicId !== undefined ? { topicId: dto.topicId } : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(youtubeFields ?? {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.displayOrder !== undefined ? { displayOrder: dto.displayOrder } : {}),
      },
      include: VIDEO_INCLUDE,
    });

    return {
      message: 'Video YouTube berhasil diperbarui.',
      video: this.serializeVideo(updated, actor),
    };
  }

  async remove(id: string) {
    const existing = await this.prisma.video.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'VIDEO_NOT_FOUND',
        message: 'Video tidak ditemukan.',
        fieldErrors: {},
      });
    }

    await this.prisma.video.delete({ where: { id } });

    return {
      message: 'Video YouTube berhasil dihapus.',
    };
  }
}
