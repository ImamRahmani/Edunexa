import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttemptStatus, ContentStatus, Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import {
  formatWitaDisplay,
  formatWitaIso,
  toWitaDateObject,
  toWitaDateString,
} from '../../common/utils/wita-time.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ListStudentQuizzesQueryDto, SaveAttemptAnswersDto } from '../dto/student-quiz.dto';
import { QuestionOptionItem } from '../utils/question-options.util';
import {
  buildSmartRemediation,
  DAILY_QUIZ_QUOTA_LIMIT,
  EvaluatableQuestionInput,
  evaluateQuizAttempt,
  QuizResultSnapshot,
  RemediationPdfItem,
  RemediationVideoItem,
} from '../utils/scoring-remediation.util';

const ACTIVE_PACKAGE_INCLUDE = {
  program: {
    select: { id: true, slug: true, name: true, displayOrder: true },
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
                select: {
                  id: true,
                  name: true,
                  displayOrder: true,
                  program: {
                    select: {
                      id: true,
                      name: true,
                      displayOrder: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.QuizPackageInclude;

type ActivePackageWithQuestions = Prisma.QuizPackageGetPayload<{
  include: typeof ACTIVE_PACKAGE_INCLUDE;
}>;

@Injectable()
export class StudentQuizService {
  /**
   * AUD-M4A-001: Mutex per `(userId, packageId)` untuk mencegah race condition double-tap
   * pada `POST /student/quizzes/:id/start` menciptakan 2 baris `IN_PROGRESS` paralel.
   */
  private readonly startMutexMap = new Map<string, Promise<void>>();

  constructor(private readonly prisma: PrismaService) {}

  private async withStartLock<T>(lockKey: string, task: () => Promise<T>): Promise<T> {
    const previous = this.startMutexMap.get(lockKey) ?? Promise.resolve();
    let releaseCurrent!: () => void;
    const current = new Promise<void>((resolve) => {
      releaseCurrent = resolve;
    });
    const chained = previous.then(() => current);
    this.startMutexMap.set(lockKey, chained);

    await previous;
    try {
      return await task();
    } finally {
      releaseCurrent();
      if (this.startMutexMap.get(lockKey) === chained) {
        this.startMutexMap.delete(lockKey);
      }
    }
  }

  private async getActiveProgramIds(userId: string): Promise<string[]> {
    const memberships = await this.prisma.studentProgram.findMany({
      where: { userId },
      select: { programId: true },
    });
    return memberships.map((m) => m.programId);
  }

  private async getQuotaStatusToday(
    userId: string,
    packageId: string,
    nowUtc: Date,
  ): Promise<{
    dailyQuotaLimit: number;
    usedQuotaToday: number;
    remainingQuotaToday: number;
    witaDate: string;
    quotaResetLabel: string;
  }> {
    const todayWitaObj = toWitaDateObject(nowUtc);
    const witaDate = toWitaDateString(nowUtc);

    const usedQuotaToday = await this.prisma.quizAttempt.count({
      where: {
        userId,
        packageId,
        status: AttemptStatus.SUBMITTED,
        witaDate: todayWitaObj,
      },
    });

    return {
      dailyQuotaLimit: DAILY_QUIZ_QUOTA_LIMIT,
      usedQuotaToday,
      remainingQuotaToday: Math.max(0, DAILY_QUIZ_QUOTA_LIMIT - usedQuotaToday),
      witaDate,
      quotaResetLabel: '00:00 WITA',
    };
  }

  private computeRemainingSeconds(expiresAt: Date | null, nowUtc: Date): number | null {
    if (!expiresAt) return null;
    const diffMs = expiresAt.getTime() - nowUtc.getTime();
    return Math.max(0, Math.ceil(diffMs / 1000));
  }

  private mapPackageQuestionsToEvaluatable(
    pkg: ActivePackageWithQuestions,
  ): EvaluatableQuestionInput[] {
    return pkg.questions.map((link) => {
      const q = link.question;
      const options = Array.isArray(q.optionsJson)
        ? (q.optionsJson as unknown as QuestionOptionItem[])
        : [];
      return {
        questionId: q.id,
        topicId: q.topic.id,
        topicTitle: q.topic.title,
        subjectName: q.topic.subject.name,
        programDisplayOrder: q.topic.subject.program.displayOrder,
        subjectDisplayOrder: q.topic.subject.displayOrder,
        topicDisplayOrder: q.topic.displayOrder,
        passageText: q.passageText,
        questionText: q.questionText,
        questionImageKey: q.questionImageKey,
        options,
        correctOption: q.correctOption,
        explanationText: q.explanationText,
        explanationImageKey: q.explanationImageKey,
      };
    });
  }

  /**
   * Menyelesaikan sesi kuis dalam 1 transaksi database, membekukan hasil & pembahasan
   * ke `result_snapshot_json` (ADR-003), dan mengisi baris `attempt_answers` untuk soal
   * kosong agar gambar soal/pembahasan pada riwayat tetap terotorisasi (ADR-006).
   */
  private async finalizeAttemptInTransaction(
    attemptId: string,
    autoSubmitted: boolean,
    nowUtc: Date,
  ): Promise<{
    id: string;
    userId: string;
    packageId: string;
    status: AttemptStatus;
    startedAt: Date;
    expiresAt: Date | null;
    submittedAt: Date;
    witaDate: Date;
    totalScore: number;
    autoSubmitted: boolean;
    resultSnapshotJson: QuizResultSnapshot;
  }> {
    return this.prisma.$transaction(async (tx) => {
      const attempt = await tx.quizAttempt.findUnique({
        where: { id: attemptId },
        include: {
          answers: true,
        },
      });

      if (!attempt) {
        throw new NotFoundException({
          errorCode: 'ATTEMPT_NOT_FOUND',
          message: 'Sesi latihan tidak ditemukan.',
          fieldErrors: {},
        });
      }

      if (attempt.status === AttemptStatus.SUBMITTED && attempt.resultSnapshotJson) {
        return {
          id: attempt.id,
          userId: attempt.userId,
          packageId: attempt.packageId,
          status: attempt.status,
          startedAt: attempt.startedAt,
          expiresAt: attempt.expiresAt,
          submittedAt: attempt.submittedAt ?? nowUtc,
          witaDate: attempt.witaDate ?? toWitaDateObject(nowUtc),
          totalScore: attempt.totalScore ?? 0,
          autoSubmitted: attempt.autoSubmitted,
          resultSnapshotJson: attempt.resultSnapshotJson as unknown as QuizResultSnapshot,
        };
      }

      const pkg = await tx.quizPackage.findUnique({
        where: { id: attempt.packageId },
        include: ACTIVE_PACKAGE_INCLUDE,
      });

      if (!pkg) {
        throw new NotFoundException({
          errorCode: 'QUIZ_PACKAGE_NOT_FOUND',
          message: 'Paket latihan tidak ditemukan.',
          fieldErrors: {},
        });
      }

      const evaluatableQuestions = this.mapPackageQuestionsToEvaluatable(pkg);
      const answersByQuestionId = new Map<string, string | null>();
      for (const ans of attempt.answers) {
        answersByQuestionId.set(ans.questionId, ans.selectedOption);
      }

      const snapshot = evaluateQuizAttempt({
        packageId: pkg.id,
        packageTitle: pkg.title,
        programId: pkg.program.id,
        programName: pkg.program.name,
        durationMinutes: pkg.durationMinutes,
        questions: evaluatableQuestions,
        answersByQuestionId,
      });

      // Pastikan setiap soal dalam paket memiliki entri di attempt_answers (null jika kosong)
      // sehingga otorisasi /media/images/:key untuk pembahasan riwayat selalu konsisten.
      for (const q of evaluatableQuestions) {
        if (!answersByQuestionId.has(q.questionId)) {
          await tx.attemptAnswer.upsert({
            where: {
              attemptId_questionId: {
                attemptId: attempt.id,
                questionId: q.questionId,
              },
            },
            update: {},
            create: {
              attemptId: attempt.id,
              questionId: q.questionId,
              selectedOption: null,
            },
          });
        }
      }

      const effectiveSubmittedAt =
        autoSubmitted && attempt.expiresAt && attempt.expiresAt.getTime() < nowUtc.getTime()
          ? attempt.expiresAt
          : nowUtc;
      const witaDateObj = toWitaDateObject(effectiveSubmittedAt);

      const updated = await tx.quizAttempt.update({
        where: { id: attempt.id },
        data: {
          status: AttemptStatus.SUBMITTED,
          submittedAt: effectiveSubmittedAt,
          witaDate: witaDateObj,
          totalScore: snapshot.totalScore,
          autoSubmitted,
          resultSnapshotJson: snapshot as unknown as Prisma.InputJsonValue,
        },
      });

      return {
        id: updated.id,
        userId: updated.userId,
        packageId: updated.packageId,
        status: updated.status,
        startedAt: updated.startedAt,
        expiresAt: updated.expiresAt,
        submittedAt: updated.submittedAt ?? effectiveSubmittedAt,
        witaDate: updated.witaDate ?? witaDateObj,
        totalScore: updated.totalScore ?? snapshot.totalScore,
        autoSubmitted: updated.autoSubmitted,
        resultSnapshotJson: snapshot,
      };
    });
  }

  /**
   * ADR-004: Lazy Auto-Submit untuk seluruh sesi IN_PROGRESS milik murid yang sudah kedaluwarsa.
   * Diekspor juga untuk dipakai di GET /student/home pada M5 (TASK-018).
   */
  async autoSubmitExpiredAttemptsForUser(
    userId: string,
    nowUtc: Date = new Date(),
  ): Promise<Array<{ attemptId: string; packageId: string }>> {
    const expiredAttempts = await this.prisma.quizAttempt.findMany({
      where: {
        userId,
        status: AttemptStatus.IN_PROGRESS,
        expiresAt: { lt: nowUtc },
      },
      select: { id: true, packageId: true },
    });

    const finalized: Array<{ attemptId: string; packageId: string }> = [];
    for (const attempt of expiredAttempts) {
      await this.finalizeAttemptInTransaction(attempt.id, true, nowUtc);
      finalized.push({ attemptId: attempt.id, packageId: attempt.packageId });
    }
    return finalized;
  }

  /**
   * BR-008: Query live Video PUBLISHED & fallback PDF PUBLISHED untuk topik lemah (< 60%).
   */
  private async resolveLiveRemediation(snapshot: QuizResultSnapshot) {
    const weakTopicIds = snapshot.topicScores
      .filter((t) => t.score < 60)
      .map((t) => t.topicId);

    const videosByTopic = new Map<string, RemediationVideoItem[]>();
    const pdfsByTopic = new Map<string, RemediationPdfItem[]>();

    if (weakTopicIds.length > 0) {
      const publishedVideos = await this.prisma.video.findMany({
        where: {
          topicId: { in: weakTopicIds },
          status: ContentStatus.PUBLISHED,
        },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          topicId: true,
          title: true,
          youtubeUrl: true,
          youtubeVideoId: true,
          displayOrder: true,
        },
      });

      for (const v of publishedVideos) {
        const list = videosByTopic.get(v.topicId) ?? [];
        list.push({
          id: v.id,
          title: v.title,
          youtubeUrl: v.youtubeUrl,
          youtubeVideoId: v.youtubeVideoId,
          displayOrder: v.displayOrder,
        });
        videosByTopic.set(v.topicId, list);
      }

      const topicIdsWithoutVideo = weakTopicIds.filter(
        (topicId) => (videosByTopic.get(topicId)?.length ?? 0) === 0,
      );

      if (topicIdsWithoutVideo.length > 0) {
        const publishedPdfs = await this.prisma.pdfModule.findMany({
          where: {
            topicId: { in: topicIdsWithoutVideo },
            status: ContentStatus.PUBLISHED,
          },
          orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
          select: {
            id: true,
            topicId: true,
            title: true,
            originalFilename: true,
            fileSizeBytes: true,
            displayOrder: true,
          },
        });

        for (const pdf of publishedPdfs) {
          const list = pdfsByTopic.get(pdf.topicId) ?? [];
          list.push({
            id: pdf.id,
            title: pdf.title,
            originalFilename: pdf.originalFilename,
            fileSizeBytes: pdf.fileSizeBytes,
            streamPath: `/media/pdfs/${pdf.id}/stream`,
            displayOrder: pdf.displayOrder,
          });
          pdfsByTopic.set(pdf.topicId, list);
        }
      }
    }

    return buildSmartRemediation(snapshot.topicScores, videosByTopic, pdfsByTopic);
  }

  private async buildResultPayload(
    attempt: {
      id: string;
      userId: string;
      packageId: string;
      startedAt: Date;
      submittedAt: Date;
      witaDate: Date;
      totalScore: number;
      autoSubmitted: boolean;
      resultSnapshotJson: QuizResultSnapshot;
    },
    nowUtc: Date,
  ) {
    const snapshot = attempt.resultSnapshotJson;
    const remediationResult = await this.resolveLiveRemediation(snapshot);
    const quota = await this.getQuotaStatusToday(attempt.userId, attempt.packageId, nowUtc);

    const [livePackage, activeProgramIds, existingInProgress] = await Promise.all([
      this.prisma.quizPackage.findUnique({
        where: { id: attempt.packageId },
        select: {
          id: true,
          programId: true,
          status: true,
          deletedAt: true,
          questions: {
            where: { question: { deletedAt: null } },
            select: { questionId: true },
          },
        },
      }),
      this.getActiveProgramIds(attempt.userId),
      this.prisma.quizAttempt.findFirst({
        where: {
          userId: attempt.userId,
          packageId: attempt.packageId,
          status: AttemptStatus.IN_PROGRESS,
        },
        select: { id: true },
      }),
    ]);

    let canRetry = true;
    let retryBlockedReason: string | null = null;

    if (
      !livePackage ||
      livePackage.deletedAt !== null ||
      livePackage.status !== ContentStatus.PUBLISHED ||
      livePackage.questions.length === 0
    ) {
      canRetry = false;
      retryBlockedReason = 'Paket latihan sedang tidak tersedia (Draf).';
    } else if (!activeProgramIds.includes(livePackage.programId)) {
      canRetry = false;
      retryBlockedReason = 'Program untuk paket latihan ini tidak lagi aktif pada akun Anda.';
    } else if (quota.remainingQuotaToday <= 0 && !existingInProgress) {
      canRetry = false;
      retryBlockedReason = 'Batas 3 percobaan hari ini telah tercapai. Reset pukul 00:00 WITA.';
    }

    return {
      attemptId: attempt.id,
      packageId: snapshot.packageId,
      packageTitle: snapshot.packageTitle,
      programId: snapshot.programId,
      programName: snapshot.programName,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      submittedAtWita: formatWitaDisplay(attempt.submittedAt),
      witaDate: toWitaDateString(attempt.submittedAt),
      serverTimeWita: formatWitaIso(nowUtc),
      autoSubmitted: attempt.autoSubmitted,
      autoSubmittedBanner: attempt.autoSubmitted
        ? 'Waktu pengerjaan telah habis. Jawaban terakhir Anda dikumpulkan secara otomatis.'
        : null,
      summary: {
        totalQuestions: snapshot.totalQuestions,
        correctCount: snapshot.correctCount,
        wrongCount: snapshot.wrongCount,
        unansweredCount: snapshot.unansweredCount,
        totalScore: snapshot.totalScore,
      },
      topicScores: snapshot.topicScores.map((topic) => ({
        topicId: topic.topicId,
        topicTitle: topic.topicTitle,
        subjectName: topic.subjectName,
        correctCount: topic.correctCount,
        totalCount: topic.totalCount,
        score: topic.score,
        isWeak: topic.isWeak,
        statusLabel: topic.isWeak ? 'Lemah' : 'Lulus',
      })),
      allTopicsPassed: remediationResult.allTopicsPassed,
      appreciationMessage: remediationResult.appreciationMessage,
      remediation: remediationResult.remediation,
      reviewItems: snapshot.items.map((item) => ({
        number: item.number,
        questionId: item.questionId,
        topicId: item.topicId,
        topicTitle: item.topicTitle,
        passageText: item.passageText,
        questionText: item.questionText,
        questionImagePath: item.questionImageKey ? `/media/images/${item.questionImageKey}` : null,
        options: item.options,
        selectedOption: item.selectedOption,
        correctOption: item.correctOption,
        isCorrect: item.isCorrect,
        isUnanswered: item.isUnanswered,
        explanationText: item.explanationText,
        explanationImagePath: item.explanationImageKey
          ? `/media/images/${item.explanationImageKey}`
          : null,
      })),
      quota,
      canRetry,
      retryBlockedReason,
    };
  }

  /**
   * GET /api/v1/student/quizzes
   */
  async listPackages(query: ListStudentQuizzesQueryDto, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const activeProgramIds = await this.getActiveProgramIds(actor.id);

    if (query.programId && !activeProgramIds.includes(query.programId)) {
      throw new ForbiddenException({
        errorCode: 'PROGRAM_ACCESS_DENIED',
        message: 'Program yang diminta tidak aktif pada akun Anda.',
        fieldErrors: {},
      });
    }

    await this.autoSubmitExpiredAttemptsForUser(actor.id, nowUtc);

    const targetProgramIds = query.programId ? [query.programId] : activeProgramIds;
    const serverTimeWita = formatWitaIso(nowUtc);
    const witaDate = toWitaDateString(nowUtc);

    if (targetProgramIds.length === 0) {
      return {
        serverTimeWita,
        witaDate,
        quizzes: [],
      };
    }

    const packages = await this.prisma.quizPackage.findMany({
      where: {
        programId: { in: targetProgramIds },
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
      },
      orderBy: [{ createdAt: 'desc' }],
      include: {
        program: {
          select: { id: true, slug: true, name: true, displayOrder: true },
        },
        questions: {
          where: { question: { deletedAt: null } },
          select: { questionId: true },
        },
      },
    });

    const activePackages = packages.filter((pkg) => pkg.questions.length > 0);
    const packageIds = activePackages.map((pkg) => pkg.id);
    const todayWitaObj = toWitaDateObject(nowUtc);

    const [todaySubmittedAttempts, inProgressAttempts] =
      packageIds.length > 0
        ? await Promise.all([
            this.prisma.quizAttempt.findMany({
              where: {
                userId: actor.id,
                packageId: { in: packageIds },
                status: AttemptStatus.SUBMITTED,
                witaDate: todayWitaObj,
              },
              select: { packageId: true },
            }),
            this.prisma.quizAttempt.findMany({
              where: {
                userId: actor.id,
                packageId: { in: packageIds },
                status: AttemptStatus.IN_PROGRESS,
              },
              select: {
                id: true,
                packageId: true,
                startedAt: true,
                expiresAt: true,
                _count: {
                  select: { answers: true },
                },
              },
            }),
          ])
        : [[], []];

    const usedMap = new Map<string, number>();
    for (const att of todaySubmittedAttempts) {
      usedMap.set(att.packageId, (usedMap.get(att.packageId) ?? 0) + 1);
    }

    const inProgressMap = new Map<string, (typeof inProgressAttempts)[number]>();
    for (const att of inProgressAttempts) {
      inProgressMap.set(att.packageId, att);
    }

    return {
      serverTimeWita,
      witaDate,
      quizzes: activePackages.map((pkg) => {
        const usedQuotaToday = usedMap.get(pkg.id) ?? 0;
        const remainingQuotaToday = Math.max(0, DAILY_QUIZ_QUOTA_LIMIT - usedQuotaToday);
        const inProgress = inProgressMap.get(pkg.id) ?? null;

        return {
          id: pkg.id,
          title: pkg.title,
          description: pkg.description,
          program: pkg.program,
          questionCount: pkg.questions.length,
          durationMinutes: pkg.durationMinutes,
          dailyQuotaLimit: DAILY_QUIZ_QUOTA_LIMIT,
          usedQuotaToday,
          remainingQuotaToday,
          quotaResetLabel: '00:00 WITA',
          hasInProgress: Boolean(inProgress),
          inProgressAttemptId: inProgress?.id ?? null,
          inProgressAnsweredCount: inProgress?._count.answers ?? 0,
          inProgressExpiresAt: inProgress?.expiresAt ?? null,
          canStart: Boolean(inProgress) || remainingQuotaToday > 0,
        };
      }),
    };
  }

  /**
   * GET /api/v1/student/quizzes/:id (MOB-11 Pra-Latihan)
   */
  async getPackageDetail(packageId: string, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const activeProgramIds = await this.getActiveProgramIds(actor.id);

    const pkg = await this.prisma.quizPackage.findFirst({
      where: { id: packageId, deletedAt: null },
      include: ACTIVE_PACKAGE_INCLUDE,
    });

    if (!pkg || pkg.status !== ContentStatus.PUBLISHED || pkg.questions.length === 0) {
      throw new NotFoundException({
        errorCode: 'QUIZ_PACKAGE_NOT_FOUND',
        message: 'Paket latihan tidak ditemukan atau belum diterbitkan.',
        fieldErrors: {},
      });
    }

    if (!activeProgramIds.includes(pkg.programId)) {
      throw new ForbiddenException({
        errorCode: 'PROGRAM_ACCESS_DENIED',
        message: 'Paket latihan ini berada di luar program aktif Anda.',
        fieldErrors: {},
      });
    }

    // ADR-004: Jika ada sesi tertunda yang kedaluwarsa pada paket ini, langsung auto-submit
    let autoSubmittedAttemptId: string | null = null;
    const existingInProgress = await this.prisma.quizAttempt.findFirst({
      where: {
        userId: actor.id,
        packageId: pkg.id,
        status: AttemptStatus.IN_PROGRESS,
      },
      include: {
        _count: { select: { answers: true } },
      },
    });

    let activeSession: {
      attemptId: string;
      startedAt: Date;
      expiresAt: Date | null;
      remainingSeconds: number | null;
      answeredCount: number;
    } | null = null;

    if (existingInProgress) {
      if (
        existingInProgress.expiresAt &&
        nowUtc.getTime() > existingInProgress.expiresAt.getTime()
      ) {
        await this.finalizeAttemptInTransaction(existingInProgress.id, true, nowUtc);
        autoSubmittedAttemptId = existingInProgress.id;
      } else {
        activeSession = {
          attemptId: existingInProgress.id,
          startedAt: existingInProgress.startedAt,
          expiresAt: existingInProgress.expiresAt,
          remainingSeconds: this.computeRemainingSeconds(existingInProgress.expiresAt, nowUtc),
          answeredCount: existingInProgress._count.answers,
        };
      }
    }

    const quota = await this.getQuotaStatusToday(actor.id, pkg.id, nowUtc);

    const topicCountMap = new Map<string, { topicId: string; topicTitle: string; questionCount: number }>();
    for (const item of pkg.questions) {
      const t = item.question.topic;
      const cur = topicCountMap.get(t.id);
      if (cur) {
        cur.questionCount += 1;
      } else {
        topicCountMap.set(t.id, { topicId: t.id, topicTitle: t.title, questionCount: 1 });
      }
    }

    return {
      serverTimeWita: formatWitaIso(nowUtc),
      quiz: {
        id: pkg.id,
        title: pkg.title,
        description: pkg.description,
        program: pkg.program,
        questionCount: pkg.questions.length,
        durationMinutes: pkg.durationMinutes,
        topics: Array.from(topicCountMap.values()),
      },
      quota,
      inProgressAttempt: activeSession,
      autoSubmittedAttemptId,
      canStart: Boolean(activeSession) || quota.remainingQuotaToday > 0,
      ctaState: activeSession
        ? 'RESUME'
        : quota.remainingQuotaToday > 0
          ? 'START'
          : 'QUOTA_EXCEEDED',
    };
  }

  /**
   * POST /api/v1/student/quizzes/:id/start
   * - Jika ada sesi IN_PROGRESS valid -> resume tanpa mengurangi kuota (BR-007, AC-009)
   * - Jika sesi IN_PROGRESS kedaluwarsa -> lazy auto-submit & kembalikan hasil (AC-010)
   * - Jika sesi baru -> validasi kuota harian < 3 WITA (AC-011)
   * - Jangan pernah membocorkan kunci jawaban & pembahasan pada soal aktif!
   */
  async startOrResumeQuiz(packageId: string, actor: AuthenticatedUser) {
    return this.withStartLock(`${actor.id}:${packageId}`, async () => {
      const nowUtc = new Date();
      const activeProgramIds = await this.getActiveProgramIds(actor.id);

      const pkg = await this.prisma.quizPackage.findFirst({
        where: { id: packageId, deletedAt: null },
        include: ACTIVE_PACKAGE_INCLUDE,
      });

      if (!pkg || pkg.status !== ContentStatus.PUBLISHED || pkg.questions.length === 0) {
        throw new NotFoundException({
          errorCode: 'QUIZ_PACKAGE_NOT_FOUND',
          message: 'Paket latihan tidak ditemukan atau belum diterbitkan.',
          fieldErrors: {},
        });
      }

      if (!activeProgramIds.includes(pkg.programId)) {
        throw new ForbiddenException({
          errorCode: 'PROGRAM_ACCESS_DENIED',
          message: 'Paket latihan ini berada di luar program aktif Anda.',
          fieldErrors: {},
        });
      }

      // AUD-M4A-001: Serialisasi di level DB transaction (plus row lock `FOR UPDATE` pada MySQL)
      // untuk memastikan pengecekan IN_PROGRESS + cek kuota + create bersifat atomik.
      const todayWitaObj = toWitaDateObject(nowUtc);
      const txResult = await this.prisma.$transaction(async (tx) => {
        if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function') {
          await tx.$queryRaw`SELECT id FROM users WHERE id = ${actor.id} FOR UPDATE`;
        }

        const existingInProgress = await tx.quizAttempt.findFirst({
          where: {
            userId: actor.id,
            packageId: pkg.id,
            status: AttemptStatus.IN_PROGRESS,
          },
          include: {
            answers: true,
          },
        });

        if (existingInProgress) {
          if (
            existingInProgress.expiresAt &&
            nowUtc.getTime() > existingInProgress.expiresAt.getTime()
          ) {
            return {
              kind: 'EXPIRED' as const,
              attemptId: existingInProgress.id,
            };
          }

          return {
            kind: 'RESUMED' as const,
            attempt: existingInProgress,
          };
        }

        // Sesi baru -> wajib cek kuota 3x/hari WITA di dalam transaksi terkunci
        const usedQuotaToday = await tx.quizAttempt.count({
          where: {
            userId: actor.id,
            packageId: pkg.id,
            status: AttemptStatus.SUBMITTED,
            witaDate: todayWitaObj,
          },
        });

        if (usedQuotaToday >= DAILY_QUIZ_QUOTA_LIMIT) {
          throw new BadRequestException({
            errorCode: 'DAILY_QUOTA_EXCEEDED',
            message: 'Batas 3 percobaan hari ini telah tercapai. Reset pukul 00:00 WITA.',
            fieldErrors: {},
          });
        }

        const expiresAt = pkg.durationMinutes
          ? new Date(nowUtc.getTime() + pkg.durationMinutes * 60 * 1000)
          : null;

        const created = await tx.quizAttempt.create({
          data: {
            userId: actor.id,
            packageId: pkg.id,
            status: AttemptStatus.IN_PROGRESS,
            startedAt: nowUtc,
            expiresAt,
          },
        });

        return {
          kind: 'CREATED' as const,
          attempt: created,
        };
      });

      if (txResult.kind === 'EXPIRED') {
        const finalized = await this.finalizeAttemptInTransaction(txResult.attemptId, true, nowUtc);
        const result = await this.buildResultPayload(finalized, nowUtc);
        return {
          status: 'AUTO_SUBMITTED' as const,
          resumed: false,
          autoSubmitted: true,
          attemptId: finalized.id,
          result,
        };
      }

      if (txResult.kind === 'RESUMED') {
        const savedAnswers: Record<string, string | null> = {};
        for (const ans of txResult.attempt.answers) {
          savedAnswers[ans.questionId] = ans.selectedOption;
        }

        return {
          status: 'IN_PROGRESS' as const,
          resumed: true,
          autoSubmitted: false,
          attempt: {
            id: txResult.attempt.id,
            packageId: pkg.id,
            packageTitle: pkg.title,
            programName: pkg.program.name,
            durationMinutes: pkg.durationMinutes,
            startedAt: txResult.attempt.startedAt,
            expiresAt: txResult.attempt.expiresAt,
            remainingSeconds: this.computeRemainingSeconds(txResult.attempt.expiresAt, nowUtc),
            serverTimeWita: formatWitaIso(nowUtc),
          },
          questions: this.serializeQuestionsForTaking(pkg),
          savedAnswers,
        };
      }

      return {
        status: 'IN_PROGRESS' as const,
        resumed: false,
        autoSubmitted: false,
        attempt: {
          id: txResult.attempt.id,
          packageId: pkg.id,
          packageTitle: pkg.title,
          programName: pkg.program.name,
          durationMinutes: pkg.durationMinutes,
          startedAt: txResult.attempt.startedAt,
          expiresAt: txResult.attempt.expiresAt,
          remainingSeconds: this.computeRemainingSeconds(txResult.attempt.expiresAt, nowUtc),
          serverTimeWita: formatWitaIso(nowUtc),
        },
        questions: this.serializeQuestionsForTaking(pkg),
        savedAnswers: {},
      };
    });
  }

  private serializeQuestionsForTaking(pkg: ActivePackageWithQuestions) {
    return pkg.questions.map((link, index) => {
      const q = link.question;
      const options = Array.isArray(q.optionsJson)
        ? (q.optionsJson as unknown as QuestionOptionItem[])
        : [];
      return {
        number: index + 1,
        questionId: q.id,
        topicId: q.topic.id,
        topicTitle: q.topic.title,
        passageText: q.passageText,
        questionText: q.questionText,
        questionImagePath: q.questionImageKey ? `/media/images/${q.questionImageKey}` : null,
        options,
      };
    });
  }

  /**
   * PUT /api/v1/student/attempts/:id/answers
   * Auto-save idempoten (UPSERT) untuk 1 jawaban maupun batch.
   */
  async saveAnswers(attemptId: string, dto: SaveAttemptAnswersDto, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const items =
      dto.answers && dto.answers.length > 0
        ? dto.answers
        : dto.questionId
          ? [{ questionId: dto.questionId, selectedOption: dto.selectedOption ?? null }]
          : [];

    if (items.length === 0) {
      throw new BadRequestException({
        errorCode: 'ANSWERS_REQUIRED',
        message: 'Minimal 1 jawaban wajib dikirim untuk disimpan.',
        fieldErrors: { answers: 'Kirim minimal 1 jawaban.' },
      });
    }

    const attempt = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        userId: true,
        packageId: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!attempt) {
      throw new NotFoundException({
        errorCode: 'ATTEMPT_NOT_FOUND',
        message: 'Sesi latihan tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (attempt.userId !== actor.id) {
      throw new ForbiddenException({
        errorCode: 'FORBIDDEN_ATTEMPT_ACCESS',
        message: 'Anda tidak memiliki akses ke sesi latihan ini.',
        fieldErrors: {},
      });
    }

    if (attempt.status === AttemptStatus.SUBMITTED) {
      throw new ConflictException({
        errorCode: 'ATTEMPT_ALREADY_SUBMITTED',
        message: 'Sesi latihan ini sudah diselesaikan dan tidak dapat diubah lagi.',
        fieldErrors: {},
      });
    }

    if (attempt.expiresAt && nowUtc.getTime() > attempt.expiresAt.getTime()) {
      await this.finalizeAttemptInTransaction(attempt.id, true, nowUtc);
      throw new ConflictException({
        errorCode: 'ATTEMPT_TIME_EXPIRED',
        message: 'Waktu pengerjaan telah habis. Jawaban terakhir Anda telah dikumpulkan otomatis.',
        fieldErrors: {},
      });
    }

    const packageQuestions = await this.prisma.quizPackageQuestion.findMany({
      where: {
        packageId: attempt.packageId,
        question: { deletedAt: null },
      },
      include: {
        question: {
          select: { id: true, optionsJson: true },
        },
      },
    });

    const validQuestionOptionsMap = new Map<string, Set<string>>();
    for (const pq of packageQuestions) {
      const opts = Array.isArray(pq.question.optionsJson)
        ? (pq.question.optionsJson as unknown as QuestionOptionItem[])
        : [];
      validQuestionOptionsMap.set(
        pq.questionId,
        new Set(opts.map((o) => o.label.toUpperCase())),
      );
    }

    // Deduplikasi: entri terakhir untuk questionId yang sama menang
    const deduped = new Map<string, string | null>();
    for (const item of items) {
      const allowedLabels = validQuestionOptionsMap.get(item.questionId);
      if (!allowedLabels) {
        throw new BadRequestException({
          errorCode: 'QUESTION_NOT_IN_PACKAGE',
          message: 'Soal tidak termasuk dalam paket latihan pada sesi ini.',
          fieldErrors: { questionId: 'Soal tidak valid untuk paket latihan ini.' },
        });
      }
      if (item.selectedOption !== null && !allowedLabels.has(item.selectedOption)) {
        throw new BadRequestException({
          errorCode: 'INVALID_SELECTED_OPTION',
          message: `Pilihan ${item.selectedOption} tidak tersedia pada butir soal tersebut.`,
          fieldErrors: { selectedOption: 'Pilih opsi jawaban yang tersedia.' },
        });
      }
      deduped.set(item.questionId, item.selectedOption);
    }

    await this.prisma.$transaction(async (tx) => {
      for (const [questionId, selectedOption] of deduped.entries()) {
        await tx.attemptAnswer.upsert({
          where: {
            attemptId_questionId: {
              attemptId: attempt.id,
              questionId,
            },
          },
          update: {
            selectedOption,
            answeredAt: nowUtc,
          },
          create: {
            attemptId: attempt.id,
            questionId,
            selectedOption,
            answeredAt: nowUtc,
          },
        });
      }
    });

    return {
      attemptId: attempt.id,
      savedCount: deduped.size,
      serverTimeWita: formatWitaIso(nowUtc),
      remainingSeconds: this.computeRemainingSeconds(attempt.expiresAt, nowUtc),
    };
  }

  /**
   * POST /api/v1/student/attempts/:id/submit
   */
  async submitAttempt(attemptId: string, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const existing = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        userId: true,
        status: true,
        expiresAt: true,
      },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'ATTEMPT_NOT_FOUND',
        message: 'Sesi latihan tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (existing.userId !== actor.id) {
      throw new ForbiddenException({
        errorCode: 'FORBIDDEN_ATTEMPT_ACCESS',
        message: 'Anda tidak memiliki akses ke sesi latihan ini.',
        fieldErrors: {},
      });
    }

    const isExpired = Boolean(existing.expiresAt && nowUtc.getTime() > existing.expiresAt.getTime());
    const finalized = await this.finalizeAttemptInTransaction(attemptId, isExpired, nowUtc);
    const result = await this.buildResultPayload(finalized, nowUtc);

    return {
      message: finalized.autoSubmitted
        ? 'Waktu pengerjaan habis. Jawaban Anda telah dikumpulkan otomatis.'
        : 'Latihan berhasil dikumpulkan.',
      result,
    };
  }

  /**
   * GET /api/v1/student/attempts/history
   */
  async getAttemptHistory(actor: AuthenticatedUser) {
    const nowUtc = new Date();
    await this.autoSubmitExpiredAttemptsForUser(actor.id, nowUtc);

    const attempts = await this.prisma.quizAttempt.findMany({
      where: {
        userId: actor.id,
        status: AttemptStatus.SUBMITTED,
      },
      orderBy: [{ submittedAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        package: {
          select: {
            id: true,
            title: true,
            status: true,
            deletedAt: true,
            program: { select: { id: true, name: true } },
          },
        },
      },
    });

    return {
      serverTimeWita: formatWitaIso(nowUtc),
      history: attempts.map((attempt) => {
        const snapshot = attempt.resultSnapshotJson as unknown as QuizResultSnapshot | null;
        const submittedAt = attempt.submittedAt ?? attempt.createdAt;
        const hasWeakTopics = snapshot
          ? snapshot.topicScores.some((topic) => topic.score < 60)
          : (attempt.totalScore ?? 0) < 60;

        return {
          attemptId: attempt.id,
          packageId: attempt.packageId,
          packageTitle: snapshot?.packageTitle ?? attempt.package.title,
          programId: snapshot?.programId ?? attempt.package.program.id,
          programName: snapshot?.programName ?? attempt.package.program.name,
          submittedAt,
          submittedAtWita: formatWitaDisplay(submittedAt),
          witaDate: toWitaDateString(submittedAt),
          totalScore: attempt.totalScore ?? snapshot?.totalScore ?? 0,
          autoSubmitted: attempt.autoSubmitted,
          hasWeakTopics,
          statusLabel: hasWeakTopics ? 'Perlu Perbaikan' : 'Lulus',
          packageAvailable:
            attempt.package.deletedAt === null &&
            attempt.package.status === ContentStatus.PUBLISHED,
        };
      }),
    };
  }

  /**
   * GET /api/v1/student/attempts/:id/result
   */
  async getAttemptResult(attemptId: string, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const attempt = await this.prisma.quizAttempt.findUnique({
      where: { id: attemptId },
    });

    if (!attempt) {
      throw new NotFoundException({
        errorCode: 'ATTEMPT_NOT_FOUND',
        message: 'Hasil latihan tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (attempt.userId !== actor.id) {
      throw new ForbiddenException({
        errorCode: 'FORBIDDEN_ATTEMPT_ACCESS',
        message: 'Anda tidak memiliki akses ke hasil latihan ini.',
        fieldErrors: {},
      });
    }

    if (attempt.status === AttemptStatus.IN_PROGRESS) {
      if (attempt.expiresAt && nowUtc.getTime() > attempt.expiresAt.getTime()) {
        const finalized = await this.finalizeAttemptInTransaction(attempt.id, true, nowUtc);
        return {
          result: await this.buildResultPayload(finalized, nowUtc),
        };
      }
      throw new BadRequestException({
        errorCode: 'ATTEMPT_NOT_SUBMITTED',
        message: 'Sesi latihan belum diselesaikan.',
        fieldErrors: {},
      });
    }

    if (!attempt.resultSnapshotJson) {
      throw new NotFoundException({
        errorCode: 'RESULT_SNAPSHOT_MISSING',
        message: 'Data hasil latihan tidak tersedia.',
        fieldErrors: {},
      });
    }

    const result = await this.buildResultPayload(
      {
        id: attempt.id,
        userId: attempt.userId,
        packageId: attempt.packageId,
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt ?? attempt.createdAt,
        witaDate: attempt.witaDate ?? toWitaDateObject(attempt.createdAt),
        totalScore: attempt.totalScore ?? 0,
        autoSubmitted: attempt.autoSubmitted,
        resultSnapshotJson: attempt.resultSnapshotJson as unknown as QuizResultSnapshot,
      },
      nowUtc,
    );

    return { result };
  }
}
