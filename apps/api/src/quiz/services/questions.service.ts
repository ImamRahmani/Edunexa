import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, Prisma, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { UploadedFilePayload } from '../../catalog/dto/pdf-module.dto';
import {
  ValidatedExtension,
  validateFileMagicBytes,
} from '../../common/storage/file-validator.util';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateQuestionDto,
  ListQuestionsQueryDto,
  UpdateQuestionDto,
} from '../dto/question.dto';
import {
  parseAndValidateQuestionOptions,
  QuestionOptionItem,
} from '../utils/question-options.util';

export interface QuestionUploadedFiles {
  questionImage?: UploadedFilePayload[];
  explanationImage?: UploadedFilePayload[];
}

const QUESTION_INCLUDE = {
  topic: {
    select: {
      id: true,
      title: true,
      displayOrder: true,
      subjectId: true,
      subject: {
        select: {
          id: true,
          name: true,
          displayOrder: true,
          programId: true,
          program: {
            select: { id: true, slug: true, name: true, displayOrder: true },
          },
        },
      },
    },
  },
  createdBy: {
    select: { id: true, fullName: true, role: true },
  },
  _count: {
    select: {
      packageQuestions: true,
    },
  },
} satisfies Prisma.QuestionInclude;

type QuestionWithMeta = Prisma.QuestionGetPayload<{ include: typeof QUESTION_INCLUDE }>;

@Injectable()
export class QuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  private serializeQuestion(question: QuestionWithMeta, actor: AuthenticatedUser) {
    const isOwnedByMe = question.createdById === actor.id;
    const canManage = actor.role === UserRole.ADMIN || isOwnedByMe;
    const options = Array.isArray(question.optionsJson)
      ? (question.optionsJson as unknown as QuestionOptionItem[])
      : [];

    return {
      id: question.id,
      topicId: question.topicId,
      passageText: question.passageText,
      questionText: question.questionText,
      questionImageKey: question.questionImageKey,
      questionImagePath: question.questionImageKey
        ? `/media/images/${question.questionImageKey}`
        : null,
      options,
      optionCount: options.length,
      correctOption: question.correctOption,
      explanationText: question.explanationText,
      explanationImageKey: question.explanationImageKey,
      explanationImagePath: question.explanationImageKey
        ? `/media/images/${question.explanationImageKey}`
        : null,
      linkedPackageCount: question._count.packageQuestions,
      createdAt: question.createdAt,
      updatedAt: question.updatedAt,
      topic: question.topic,
      createdBy: question.createdBy,
      isOwnedByMe,
      canEdit: canManage,
      canDelete: canManage,
    };
  }

  private validateImageOrThrow(
    file: UploadedFilePayload,
    fieldName: 'questionImage' | 'explanationImage',
  ): { file: UploadedFilePayload; extension: ValidatedExtension } {
    const validation = validateFileMagicBytes('image', file.buffer, file.originalname);
    if (!validation.valid || !validation.extension) {
      throw new BadRequestException({
        errorCode: validation.errorCode ?? 'INVALID_IMAGE_FILE',
        message: validation.message ?? 'Berkas gambar tidak valid.',
        fieldErrors: {
          [fieldName]: validation.message ?? 'Berkas gambar tidak valid.',
        },
      });
    }

    return { file, extension: validation.extension };
  }

  async findAll(query: ListQuestionsQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.QuestionWhereInput = {
      deletedAt: null,
    };

    if (query.topicId) {
      where.topicId = query.topicId;
    } else if (query.subjectId) {
      where.topic = { subjectId: query.subjectId };
    } else if (query.programId) {
      where.topic = { subject: { programId: query.programId } };
    }

    if (query.createdBy) {
      where.createdById = query.createdBy === 'me' ? actor.id : query.createdBy;
    }

    if (query.search) {
      where.OR = [
        { questionText: { contains: query.search } },
        { passageText: { contains: query.search } },
        { topic: { title: { contains: query.search } } },
      ];
    }

    const questions = await this.prisma.question.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      include: QUESTION_INCLUDE,
    });

    return {
      questions: questions.map((question) => this.serializeQuestion(question, actor)),
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const question = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      include: QUESTION_INCLUDE,
    });

    if (!question) {
      throw new NotFoundException({
        errorCode: 'QUESTION_NOT_FOUND',
        message: 'Butir soal tidak ditemukan.',
        fieldErrors: {},
      });
    }

    return {
      question: this.serializeQuestion(question, actor),
    };
  }

  async create(
    dto: CreateQuestionDto,
    files: QuestionUploadedFiles | undefined,
    actor: AuthenticatedUser,
  ) {
    const topic = await this.prisma.topic.findUnique({ where: { id: dto.topicId } });
    if (!topic) {
      throw new BadRequestException({
        errorCode: 'TOPIC_NOT_FOUND',
        message: 'Bab/Topik yang dipilih tidak ditemukan.',
        fieldErrors: { topicId: 'Pilih tepat 1 bab/topik yang valid.' },
      });
    }

    const { options, correctOption } = parseAndValidateQuestionOptions(
      dto.options,
      dto.correctOption,
    );

    const questionImageFile = files?.questionImage?.[0];
    const explanationImageFile = files?.explanationImage?.[0];

    const validatedQuestionImg = questionImageFile
      ? this.validateImageOrThrow(questionImageFile, 'questionImage')
      : undefined;
    const validatedExplanationImg = explanationImageFile
      ? this.validateImageOrThrow(explanationImageFile, 'explanationImage')
      : undefined;

    const savedKeys: string[] = [];
    let questionImageKey: string | null = null;
    let explanationImageKey: string | null = null;

    try {
      if (validatedQuestionImg) {
        questionImageKey = await this.storageService.saveFile(
          'images',
          validatedQuestionImg.file.buffer,
          validatedQuestionImg.extension,
        );
        savedKeys.push(questionImageKey);
      }

      if (validatedExplanationImg) {
        explanationImageKey = await this.storageService.saveFile(
          'images',
          validatedExplanationImg.file.buffer,
          validatedExplanationImg.extension,
        );
        savedKeys.push(explanationImageKey);
      }

      const created = await this.prisma.question.create({
        data: {
          topicId: dto.topicId,
          passageText: dto.passageText ?? null,
          questionText: dto.questionText,
          questionImageKey,
          optionsJson: options as unknown as Prisma.InputJsonValue,
          correctOption,
          explanationText: dto.explanationText,
          explanationImageKey,
          createdById: actor.id,
        },
        include: QUESTION_INCLUDE,
      });

      return {
        message: 'Butir soal berhasil disimpan.',
        question: this.serializeQuestion(created, actor),
      };
    } catch (error) {
      for (const key of savedKeys) {
        await this.storageService.deleteFile('images', key);
      }
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdateQuestionDto,
    files: QuestionUploadedFiles | undefined,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      include: {
        topic: {
          select: {
            subject: { select: { programId: true } },
          },
        },
        packageQuestions: {
          include: {
            package: {
              select: { id: true, programId: true, deletedAt: true },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'QUESTION_NOT_FOUND',
        message: 'Butir soal tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (dto.topicId && dto.topicId !== existing.topicId) {
      const targetTopic = await this.prisma.topic.findUnique({
        where: { id: dto.topicId },
        include: { subject: { select: { programId: true } } },
      });
      if (!targetTopic) {
        throw new BadRequestException({
          errorCode: 'TOPIC_NOT_FOUND',
          message: 'Bab/Topik yang dipilih tidak ditemukan.',
          fieldErrors: { topicId: 'Pilih tepat 1 bab/topik yang valid.' },
        });
      }

      const conflictingActivePackage = existing.packageQuestions.find(
        (pq) => pq.package.deletedAt === null && pq.package.programId !== targetTopic.subject.programId,
      );
      if (conflictingActivePackage) {
        throw new BadRequestException({
          errorCode: 'TOPIC_PROGRAM_MISMATCH',
          message:
            'Topik baru berasal dari Program berbeda sementara soal ini masih terpakai pada Paket Latihan aktif.',
          fieldErrors: {
            topicId:
              'Lepas soal dari Paket Latihan terkait terlebih dahulu atau pilih Topik dalam Program yang sama.',
          },
        });
      }
    }

    let validatedOptions: { options: QuestionOptionItem[]; correctOption: string } | undefined;
    if (dto.options !== undefined || dto.correctOption !== undefined) {
      validatedOptions = parseAndValidateQuestionOptions(
        dto.options !== undefined ? dto.options : existing.optionsJson,
        dto.correctOption !== undefined ? dto.correctOption : existing.correctOption,
      );
    }

    const questionImageFile = files?.questionImage?.[0];
    const explanationImageFile = files?.explanationImage?.[0];

    const validatedQuestionImg = questionImageFile
      ? this.validateImageOrThrow(questionImageFile, 'questionImage')
      : undefined;
    const validatedExplanationImg = explanationImageFile
      ? this.validateImageOrThrow(explanationImageFile, 'explanationImage')
      : undefined;

    const newlySavedKeys: string[] = [];
    let nextQuestionImageKey: string | null | undefined;
    let nextExplanationImageKey: string | null | undefined;

    try {
      if (validatedQuestionImg) {
        const saved = await this.storageService.saveFile(
          'images',
          validatedQuestionImg.file.buffer,
          validatedQuestionImg.extension,
        );
        newlySavedKeys.push(saved);
        nextQuestionImageKey = saved;
      } else if (dto.removeQuestionImage) {
        nextQuestionImageKey = null;
      }

      if (validatedExplanationImg) {
        const saved = await this.storageService.saveFile(
          'images',
          validatedExplanationImg.file.buffer,
          validatedExplanationImg.extension,
        );
        newlySavedKeys.push(saved);
        nextExplanationImageKey = saved;
      } else if (dto.removeExplanationImage) {
        nextExplanationImageKey = null;
      }

      const updated = await this.prisma.question.update({
        where: { id },
        data: {
          ...(dto.topicId !== undefined ? { topicId: dto.topicId } : {}),
          ...(dto.passageText !== undefined ? { passageText: dto.passageText } : {}),
          ...(dto.questionText !== undefined ? { questionText: dto.questionText } : {}),
          ...(validatedOptions
            ? {
                optionsJson: validatedOptions.options as unknown as Prisma.InputJsonValue,
                correctOption: validatedOptions.correctOption,
              }
            : {}),
          ...(dto.explanationText !== undefined ? { explanationText: dto.explanationText } : {}),
          ...(nextQuestionImageKey !== undefined
            ? { questionImageKey: nextQuestionImageKey }
            : {}),
          ...(nextExplanationImageKey !== undefined
            ? { explanationImageKey: nextExplanationImageKey }
            : {}),
        },
        include: QUESTION_INCLUDE,
      });

      // ADR-003: Pertahankan berkas gambar lama bila soal pernah masuk ke percobaan kuis
      // agar snapshot riwayat lama tidak kehilangan gambar.
      const keysToMaybeClean: string[] = [];
      if (
        nextQuestionImageKey !== undefined &&
        existing.questionImageKey &&
        existing.questionImageKey !== nextQuestionImageKey
      ) {
        keysToMaybeClean.push(existing.questionImageKey);
      }
      if (
        nextExplanationImageKey !== undefined &&
        existing.explanationImageKey &&
        existing.explanationImageKey !== nextExplanationImageKey
      ) {
        keysToMaybeClean.push(existing.explanationImageKey);
      }

      if (keysToMaybeClean.length > 0) {
        const referencedInAttempts = await this.prisma.attemptAnswer.count({
          where: { questionId: id },
        });
        if (referencedInAttempts === 0) {
          for (const oldKey of keysToMaybeClean) {
            await this.storageService.deleteFile('images', oldKey);
          }
        }
      }

      return {
        message: 'Butir soal berhasil diperbarui.',
        question: this.serializeQuestion(updated, actor),
      };
    } catch (error) {
      for (const key of newlySavedKeys) {
        await this.storageService.deleteFile('images', key);
      }
      throw error;
    }
  }

  /**
   * ADR-003 & BR-006: Soft delete butir soal agar riwayat kuis tetap utuh.
   * Relasi pada paket aktif dilepas; jika paket PUBLISHED menjadi 0 soal aktif,
   * paket otomatis diturunkan kembali ke DRAFT.
   */
  async remove(id: string) {
    const existing = await this.prisma.question.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'QUESTION_NOT_FOUND',
        message: 'Butir soal tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const revertedPackagesCount = await this.prisma.$transaction(async (tx) => {
      const links = await tx.quizPackageQuestion.findMany({
        where: { questionId: id },
        select: { packageId: true },
      });
      const affectedPackageIds = links.map((l) => l.packageId);

      if (affectedPackageIds.length > 0) {
        await tx.quizPackageQuestion.deleteMany({
          where: { questionId: id },
        });
      }

      await tx.question.update({
        where: { id },
        data: { deletedAt: new Date() },
      });

      let reverted = 0;
      for (const packageId of affectedPackageIds) {
        const pkg = await tx.quizPackage.findFirst({
          where: { id: packageId, deletedAt: null, status: ContentStatus.PUBLISHED },
          select: { id: true },
        });
        if (!pkg) continue;

        const remainingActiveQuestions = await tx.quizPackageQuestion.count({
          where: {
            packageId,
            question: { deletedAt: null },
          },
        });
        if (remainingActiveQuestions === 0) {
          await tx.quizPackage.update({
            where: { id: packageId },
            data: { status: ContentStatus.DRAFT },
          });
          reverted += 1;
        }
      }

      return reverted;
    });

    return {
      message:
        revertedPackagesCount > 0
          ? `Butir soal berhasil dihapus. ${revertedPackagesCount} paket latihan otomatis kembali ke Draf karena tidak memiliki soal tersisa.`
          : 'Butir soal berhasil dihapus.',
    };
  }
}
