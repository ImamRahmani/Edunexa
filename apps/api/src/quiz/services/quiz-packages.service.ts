import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, Prisma, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateQuizPackageDto,
  ListQuizPackagesQueryDto,
  UpdateQuizPackageDto,
} from '../dto/quiz-package.dto';
import { QuestionOptionItem } from '../utils/question-options.util';

const PACKAGE_LIST_INCLUDE = {
  program: {
    select: { id: true, slug: true, name: true, displayOrder: true },
  },
  createdBy: {
    select: { id: true, fullName: true, role: true },
  },
  questions: {
    where: {
      question: { deletedAt: null },
    },
    orderBy: [{ displayOrder: 'asc' }],
    include: {
      question: {
        select: {
          id: true,
          topicId: true,
          passageText: true,
          questionText: true,
          questionImageKey: true,
          optionsJson: true,
          correctOption: true,
          explanationText: true,
          explanationImageKey: true,
          topic: {
            select: {
              id: true,
              title: true,
              displayOrder: true,
              subject: {
                select: { id: true, name: true, displayOrder: true },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.QuizPackageInclude;

type PackageWithMeta = Prisma.QuizPackageGetPayload<{ include: typeof PACKAGE_LIST_INCLUDE }>;

@Injectable()
export class QuizPackagesService {
  constructor(private readonly prisma: PrismaService) {}

  private serializePackage(
    pkg: PackageWithMeta,
    actor: AuthenticatedUser,
    includeQuestions: boolean,
  ) {
    const isOwnedByMe = pkg.createdById === actor.id;
    const canManage = actor.role === UserRole.ADMIN || isOwnedByMe;

    const topicMap = new Map<
      string,
      { topicId: string; topicTitle: string; subjectName: string; questionCount: number }
    >();

    for (const item of pkg.questions) {
      const topic = item.question.topic;
      const existing = topicMap.get(topic.id);
      if (existing) {
        existing.questionCount += 1;
      } else {
        topicMap.set(topic.id, {
          topicId: topic.id,
          topicTitle: topic.title,
          subjectName: topic.subject.name,
          questionCount: 1,
        });
      }
    }

    const questionCount = pkg.questions.length;
    const base = {
      id: pkg.id,
      programId: pkg.programId,
      title: pkg.title,
      description: pkg.description,
      durationMinutes: pkg.durationMinutes,
      status: pkg.status,
      questionCount,
      topicSummary: Array.from(topicMap.values()),
      canPublish: questionCount > 0,
      createdAt: pkg.createdAt,
      updatedAt: pkg.updatedAt,
      program: pkg.program,
      createdBy: pkg.createdBy,
      isOwnedByMe,
      canEdit: canManage,
      canDelete: canManage,
    };

    if (!includeQuestions) {
      return base;
    }

    return {
      ...base,
      questionIds: pkg.questions.map((item) => item.questionId),
      questions: pkg.questions.map((item) => {
        const options = Array.isArray(item.question.optionsJson)
          ? (item.question.optionsJson as unknown as QuestionOptionItem[])
          : [];
        return {
          id: item.question.id,
          displayOrder: item.displayOrder,
          topicId: item.question.topicId,
          passageText: item.question.passageText,
          questionText: item.question.questionText,
          questionImagePath: item.question.questionImageKey
            ? `/media/images/${item.question.questionImageKey}`
            : null,
          optionCount: options.length,
          correctOption: item.question.correctOption,
          topic: item.question.topic,
        };
      }),
    };
  }

  private deduplicateIds(ids: string[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of ids) {
      const trimmed = raw.trim();
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      result.push(trimmed);
    }
    return result;
  }

  private async validateQuestionsForProgram(questionIds: string[], programId: string) {
    if (questionIds.length === 0) return;

    const found = await this.prisma.question.findMany({
      where: {
        id: { in: questionIds },
        deletedAt: null,
      },
      select: {
        id: true,
        topic: {
          select: {
            subject: {
              select: { programId: true },
            },
          },
        },
      },
    });

    if (found.length !== questionIds.length) {
      throw new BadRequestException({
        errorCode: 'INVALID_QUESTIONS',
        message: 'Sebagian butir soal yang dipilih tidak ditemukan atau sudah dihapus.',
        fieldErrors: {
          questionIds: 'Periksa kembali daftar butir soal yang dipilih.',
        },
      });
    }

    const mismatched = found.find((q) => q.topic.subject.programId !== programId);
    if (mismatched) {
      throw new BadRequestException({
        errorCode: 'QUESTION_PROGRAM_MISMATCH',
        message: 'Seluruh butir soal dalam paket latihan harus berasal dari Program yang sama.',
        fieldErrors: {
          questionIds: 'Hapus soal dari Program lain sebelum menyimpan paket latihan.',
        },
      });
    }
  }

  private ensurePublishable(status: ContentStatus, questionCount: number) {
    if (status === ContentStatus.PUBLISHED && questionCount === 0) {
      throw new BadRequestException({
        errorCode: 'PACKAGE_EMPTY_QUESTIONS',
        message: 'Paket latihan minimal harus memuat 1 butir soal sebelum diterbitkan.',
        fieldErrors: {
          status: 'Tambahkan minimal 1 butir soal sebelum mengubah status menjadi Terbit.',
          questionIds: 'Pilih minimal 1 butir soal untuk menerbitkan paket latihan.',
        },
      });
    }
  }

  async findAll(query: ListQuizPackagesQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.QuizPackageWhereInput = {
      deletedAt: null,
    };

    if (query.programId) {
      where.programId = query.programId;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (query.createdBy) {
      where.createdById = query.createdBy === 'me' ? actor.id : query.createdBy;
    }
    if (query.search) {
      where.OR = [
        { title: { contains: query.search } },
        { description: { contains: query.search } },
      ];
    }

    const packages = await this.prisma.quizPackage.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      include: PACKAGE_LIST_INCLUDE,
    });

    return {
      quizPackages: packages.map((pkg) => this.serializePackage(pkg, actor, false)),
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const pkg = await this.prisma.quizPackage.findFirst({
      where: { id, deletedAt: null },
      include: PACKAGE_LIST_INCLUDE,
    });

    if (!pkg) {
      throw new NotFoundException({
        errorCode: 'QUIZ_PACKAGE_NOT_FOUND',
        message: 'Paket latihan tidak ditemukan.',
        fieldErrors: {},
      });
    }

    return {
      quizPackage: this.serializePackage(pkg, actor, true),
    };
  }

  async create(dto: CreateQuizPackageDto, actor: AuthenticatedUser) {
    const program = await this.prisma.program.findUnique({ where: { id: dto.programId } });
    if (!program) {
      throw new BadRequestException({
        errorCode: 'PROGRAM_NOT_FOUND',
        message: 'Program yang dipilih tidak ditemukan.',
        fieldErrors: { programId: 'Pilih program yang valid.' },
      });
    }

    const dedupedQuestionIds = this.deduplicateIds(dto.questionIds ?? []);
    const targetStatus = dto.status ?? ContentStatus.DRAFT;

    this.ensurePublishable(targetStatus, dedupedQuestionIds.length);
    await this.validateQuestionsForProgram(dedupedQuestionIds, dto.programId);

    const created = await this.prisma.$transaction(async (tx) => {
      const pkg = await tx.quizPackage.create({
        data: {
          programId: dto.programId,
          title: dto.title,
          description: dto.description ?? null,
          durationMinutes: dto.durationMinutes ?? null,
          status: targetStatus,
          createdById: actor.id,
          ...(dedupedQuestionIds.length > 0
            ? {
                questions: {
                  create: dedupedQuestionIds.map((questionId, index) => ({
                    questionId,
                    displayOrder: index + 1,
                  })),
                },
              }
            : {}),
        },
        include: PACKAGE_LIST_INCLUDE,
      });

      return pkg;
    });

    return {
      message: 'Paket latihan berhasil dibuat.',
      quizPackage: this.serializePackage(created, actor, true),
    };
  }

  async update(id: string, dto: UpdateQuizPackageDto, actor: AuthenticatedUser) {
    const existing = await this.prisma.quizPackage.findFirst({
      where: { id, deletedAt: null },
      include: {
        questions: {
          where: { question: { deletedAt: null } },
          orderBy: [{ displayOrder: 'asc' }],
          select: { questionId: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'QUIZ_PACKAGE_NOT_FOUND',
        message: 'Paket latihan tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const targetProgramId = dto.programId ?? existing.programId;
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

    const nextQuestionIds =
      dto.questionIds !== undefined
        ? this.deduplicateIds(dto.questionIds)
        : existing.questions.map((q) => q.questionId);
    const targetStatus = dto.status ?? existing.status;

    this.ensurePublishable(targetStatus, nextQuestionIds.length);
    await this.validateQuestionsForProgram(nextQuestionIds, targetProgramId);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.questionIds !== undefined) {
        await tx.quizPackageQuestion.deleteMany({
          where: { packageId: id },
        });
      }

      return tx.quizPackage.update({
        where: { id },
        data: {
          ...(dto.programId !== undefined ? { programId: dto.programId } : {}),
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.questionIds !== undefined && nextQuestionIds.length > 0
            ? {
                questions: {
                  create: nextQuestionIds.map((questionId, index) => ({
                    questionId,
                    displayOrder: index + 1,
                  })),
                },
              }
            : {}),
        },
        include: PACKAGE_LIST_INCLUDE,
      });
    });

    return {
      message: 'Paket latihan berhasil diperbarui.',
      quizPackage: this.serializePackage(updated, actor, true),
    };
  }

  /**
   * ADR-003: Soft delete paket latihan & turunkan ke DRAFT agar riwayat lama tetap utuh.
   */
  async remove(id: string) {
    const existing = await this.prisma.quizPackage.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'QUIZ_PACKAGE_NOT_FOUND',
        message: 'Paket latihan tidak ditemukan.',
        fieldErrors: {},
      });
    }

    await this.prisma.quizPackage.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        status: ContentStatus.DRAFT,
      },
    });

    return {
      message: 'Paket latihan berhasil dihapus.',
    };
  }
}
