import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { buildYoutubeThumbnailUrl } from '../utils/youtube.util';

@Injectable()
export class StudentCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  private async getStudentActivePrograms(userId: string) {
    const memberships = await this.prisma.studentProgram.findMany({
      where: { userId },
      include: {
        program: {
          select: {
            id: true,
            slug: true,
            name: true,
            description: true,
            displayOrder: true,
          },
        },
      },
      orderBy: { program: { displayOrder: 'asc' } },
    });

    return memberships.map((m) => m.program);
  }

  private assertProgramAccess(activeProgramIds: Set<string>, programId: string): void {
    if (!activeProgramIds.has(programId)) {
      throw new ForbiddenException({
        errorCode: 'FORBIDDEN_PROGRAM',
        message: 'Anda tidak memiliki akses ke program pembelajaran ini.',
        fieldErrors: {},
      });
    }
  }

  async getSubjects(userId: string, programId?: string) {
    const activePrograms = await this.getStudentActivePrograms(userId);
    const activeProgramIds = new Set(activePrograms.map((p) => p.id));

    if (programId) {
      this.assertProgramAccess(activeProgramIds, programId);
    }

    const targetProgramIds = programId ? [programId] : Array.from(activeProgramIds);
    if (targetProgramIds.length === 0) {
      return {
        activePrograms,
        subjects: [],
      };
    }

    const subjects = await this.prisma.subject.findMany({
      where: { programId: { in: targetProgramIds } },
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
      activePrograms,
      subjects: subjects.map((subject) => ({
        id: subject.id,
        programId: subject.programId,
        name: subject.name,
        description: subject.description,
        displayOrder: subject.displayOrder,
        program: subject.program,
        topicCount: subject._count.topics,
      })),
    };
  }

  async getTopicsBySubject(userId: string, subjectId: string) {
    const subject = await this.prisma.subject.findUnique({
      where: { id: subjectId },
      include: {
        program: {
          select: { id: true, slug: true, name: true, displayOrder: true },
        },
      },
    });

    if (!subject) {
      throw new NotFoundException({
        errorCode: 'SUBJECT_NOT_FOUND',
        message: 'Mata pelajaran tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const activePrograms = await this.getStudentActivePrograms(userId);
    const activeProgramIds = new Set(activePrograms.map((p) => p.id));
    this.assertProgramAccess(activeProgramIds, subject.programId);

    const topics = await this.prisma.topic.findMany({
      where: { subjectId },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        _count: {
          select: {
            videos: { where: { status: ContentStatus.PUBLISHED } },
            pdfModules: { where: { status: ContentStatus.PUBLISHED } },
          },
        },
      },
    });

    return {
      subject: {
        id: subject.id,
        programId: subject.programId,
        name: subject.name,
        description: subject.description,
        program: subject.program,
      },
      topics: topics.map((topic) => ({
        id: topic.id,
        subjectId: topic.subjectId,
        title: topic.title,
        description: topic.description,
        displayOrder: topic.displayOrder,
        publishedVideoCount: topic._count.videos,
        publishedPdfCount: topic._count.pdfModules,
      })),
    };
  }

  async getTopicMaterials(userId: string, topicId: string) {
    const topic = await this.prisma.topic.findUnique({
      where: { id: topicId },
      include: {
        subject: {
          select: {
            id: true,
            name: true,
            programId: true,
            program: {
              select: { id: true, slug: true, name: true },
            },
          },
        },
      },
    });

    if (!topic) {
      throw new NotFoundException({
        errorCode: 'TOPIC_NOT_FOUND',
        message: 'Bab/Topik tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const activePrograms = await this.getStudentActivePrograms(userId);
    const activeProgramIds = new Set(activePrograms.map((p) => p.id));
    this.assertProgramAccess(activeProgramIds, topic.subject.programId);

    const [videos, pdfModules] = await Promise.all([
      this.prisma.video.findMany({
        where: {
          topicId,
          status: ContentStatus.PUBLISHED,
        },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.pdfModule.findMany({
        where: {
          topicId,
          status: ContentStatus.PUBLISHED,
        },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    return {
      topic: {
        id: topic.id,
        subjectId: topic.subjectId,
        title: topic.title,
        description: topic.description,
        subject: topic.subject,
      },
      videos: videos.map((video) => ({
        id: video.id,
        topicId: video.topicId,
        title: video.title,
        youtubeUrl: video.youtubeUrl,
        youtubeVideoId: video.youtubeVideoId,
        thumbnailUrl: buildYoutubeThumbnailUrl(video.youtubeVideoId),
        displayOrder: video.displayOrder,
      })),
      pdfModules: pdfModules.map((pdf) => ({
        id: pdf.id,
        topicId: pdf.topicId,
        title: pdf.title,
        originalFilename: pdf.originalFilename,
        fileSizeBytes: pdf.fileSizeBytes,
        displayOrder: pdf.displayOrder,
        streamPath: `/media/pdfs/${pdf.id}/stream`,
      })),
    };
  }
}
