import { Injectable } from '@nestjs/common';
import { AttemptStatus, ContentStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import {
  formatWitaIso,
  toWitaDateObject,
  toWitaDateString,
} from '../../common/utils/wita-time.util';
import { PrismaService } from '../../prisma/prisma.service';
import { StudentQuizService } from '../../quiz/services/student-quiz.service';
import { DAILY_QUIZ_QUOTA_LIMIT } from '../../quiz/utils/scoring-remediation.util';
import { StudentLiveClassItem, StudentLiveClassService } from './student-live-class.service';

export type HomeHeroPriority = 'RESUME_QUIZ' | 'LIVE_CLASS' | 'DEFAULT';

export interface HomeInProgressAttempt {
  attemptId: string;
  packageId: string;
  packageTitle: string;
  programId: string;
  programName: string;
  questionCount: number;
  answeredCount: number;
  durationMinutes: number | null;
  startedAt: Date;
  expiresAt: Date | null;
  remainingSeconds: number | null;
}

export interface HomeQuizPackageCard {
  id: string;
  programId: string;
  programName: string;
  title: string;
  questionCount: number;
  durationMinutes: number | null;
  dailyQuotaLimit: number;
  usedQuotaToday: number;
  remainingQuotaToday: number;
  quotaResetLabel: string;
  hasInProgressAttempt: boolean;
  inProgressAttemptId: string | null;
}

@Injectable()
export class StudentHomeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly studentQuizService: StudentQuizService,
    private readonly studentLiveClassService: StudentLiveClassService,
  ) {}

  async getHomeSummary(actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const serverTimeWita = formatWitaIso(nowUtc);
    const witaDate = toWitaDateString(nowUtc);
    const todayWitaObj = toWitaDateObject(nowUtc);

    // Wajib jalankan lazy auto-submit lebih dahulu agar sesi bertimer yang sudah kedaluwarsa tidak muncul di Hero Prioritas 1
    const autoSubmitted = await this.studentQuizService.autoSubmitExpiredAttemptsForUser(
      actor.id,
      nowUtc,
    );

    const memberships = await this.prisma.studentProgram.findMany({
      where: { userId: actor.id },
      include: {
        program: {
          select: { id: true, slug: true, name: true, displayOrder: true },
        },
      },
      orderBy: [{ program: { displayOrder: 'asc' } }],
    });

    const activePrograms = memberships.map((m) => ({
      id: m.program.id,
      slug: m.program.slug,
      name: m.program.name,
    }));
    const activeProgramIds = activePrograms.map((p) => p.id);

    if (activeProgramIds.length === 0) {
      return {
        serverTimeWita,
        witaDate,
        student: {
          id: actor.id,
          fullName: actor.fullName,
        },
        activePrograms,
        heroPriority: 'DEFAULT' as HomeHeroPriority,
        inProgressAttempt: null as HomeInProgressAttempt | null,
        activeLiveClass: null as StudentLiveClassItem | null,
        nearestLiveClass: null as StudentLiveClassItem | null,
        latestQuizPackages: [] as HomeQuizPackageCard[],
        autoSubmittedCount: autoSubmitted.length,
      };
    }

    const [inProgressRecords, upcomingLiveRecords, latestPackagesRaw] = await Promise.all([
      this.prisma.quizAttempt.findMany({
        where: {
          userId: actor.id,
          status: AttemptStatus.IN_PROGRESS,
          package: {
            deletedAt: null,
            status: ContentStatus.PUBLISHED,
            programId: { in: activeProgramIds },
          },
        },
        orderBy: [{ updatedAt: 'desc' }, { startedAt: 'desc' }],
        include: {
          package: {
            select: {
              id: true,
              title: true,
              durationMinutes: true,
              program: { select: { id: true, name: true } },
              questions: {
                where: { question: { deletedAt: null } },
                select: { questionId: true },
              },
            },
          },
          answers: {
            where: { selectedOption: { not: null } },
            select: { questionId: true },
          },
        },
      }),
      this.prisma.liveClass.findMany({
        where: {
          programId: { in: activeProgramIds },
          endAt: { gte: nowUtc },
        },
        include: {
          program: {
            select: { id: true, slug: true, name: true, displayOrder: true },
          },
        },
        orderBy: [{ startAt: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.quizPackage.findMany({
        where: {
          deletedAt: null,
          status: ContentStatus.PUBLISHED,
          programId: { in: activeProgramIds },
        },
        include: {
          program: {
            select: { id: true, slug: true, name: true },
          },
          questions: {
            where: { question: { deletedAt: null } },
            select: { questionId: true },
          },
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 12,
      }),
    ]);

    // 1. Sesi kuis IN_PROGRESS terbaru (Hero Banner Prioritas 1)
    const activeAttempt = inProgressRecords.find((item) => item.package.questions.length > 0);
    let inProgressAttempt: HomeInProgressAttempt | null = null;
    if (activeAttempt) {
      const validQuestionIds = new Set(activeAttempt.package.questions.map((q) => q.questionId));
      const answeredCount = activeAttempt.answers.filter((ans) =>
        validQuestionIds.has(ans.questionId),
      ).length;
      const remainingSeconds = activeAttempt.expiresAt
        ? Math.max(0, Math.ceil((activeAttempt.expiresAt.getTime() - nowUtc.getTime()) / 1000))
        : null;

      inProgressAttempt = {
        attemptId: activeAttempt.id,
        packageId: activeAttempt.packageId,
        packageTitle: activeAttempt.package.title,
        programId: activeAttempt.package.program.id,
        programName: activeAttempt.package.program.name,
        questionCount: activeAttempt.package.questions.length,
        answeredCount,
        durationMinutes: activeAttempt.package.durationMinutes,
        startedAt: activeAttempt.startedAt,
        expiresAt: activeAttempt.expiresAt,
        remainingSeconds,
      };
    }

    // 2. Jadwal Live Class H-15 mnt / LIVE (Hero Banner Prioritas 2) & Terdekat
    const mappedUpcomingLive = upcomingLiveRecords.map((record) =>
      this.studentLiveClassService.mapStudentItem(record, nowUtc),
    );
    const activeLiveClass =
      mappedUpcomingLive.find((item) => item.status === 'LIVE') ??
      mappedUpcomingLive.find((item) => item.status === 'JOINABLE') ??
      null;
    const nearestLiveClass = mappedUpcomingLive[0] ?? null;

    // 3. Maksimal 4 Paket Latihan PUBLISHED terbaru lengkap dengan sisa kuota WITA
    const validLatestPackages = latestPackagesRaw
      .filter((pkg) => pkg.questions.length > 0)
      .slice(0, 4);
    const latestPackageIds = validLatestPackages.map((pkg) => pkg.id);

    const inProgressByPackage = new Map<string, string>();
    for (const attempt of inProgressRecords) {
      if (!inProgressByPackage.has(attempt.packageId)) {
        inProgressByPackage.set(attempt.packageId, attempt.id);
      }
    }

    const usedCountByPackage = new Map<string, number>();
    if (latestPackageIds.length > 0) {
      const submittedToday = await this.prisma.quizAttempt.findMany({
        where: {
          userId: actor.id,
          packageId: { in: latestPackageIds },
          status: AttemptStatus.SUBMITTED,
          witaDate: todayWitaObj,
        },
        select: { packageId: true },
      });

      for (const row of submittedToday) {
        usedCountByPackage.set(row.packageId, (usedCountByPackage.get(row.packageId) ?? 0) + 1);
      }
    }

    const latestQuizPackages: HomeQuizPackageCard[] = validLatestPackages.map((pkg) => {
      const usedQuotaToday = usedCountByPackage.get(pkg.id) ?? 0;
      const inProgressId = inProgressByPackage.get(pkg.id) ?? null;

      return {
        id: pkg.id,
        programId: pkg.programId,
        programName: pkg.program.name,
        title: pkg.title,
        questionCount: pkg.questions.length,
        durationMinutes: pkg.durationMinutes,
        dailyQuotaLimit: DAILY_QUIZ_QUOTA_LIMIT,
        usedQuotaToday,
        remainingQuotaToday: Math.max(0, DAILY_QUIZ_QUOTA_LIMIT - usedQuotaToday),
        quotaResetLabel: 'Reset pukul 00:00 WITA',
        hasInProgressAttempt: inProgressId !== null,
        inProgressAttemptId: inProgressId,
      };
    });

    // 4. Penentuan Prioritas Hero Banner (MOB-04)
    let heroPriority: HomeHeroPriority = 'DEFAULT';
    if (inProgressAttempt) {
      heroPriority = 'RESUME_QUIZ';
    } else if (activeLiveClass) {
      heroPriority = 'LIVE_CLASS';
    }

    return {
      serverTimeWita,
      witaDate,
      student: {
        id: actor.id,
        fullName: actor.fullName,
      },
      activePrograms,
      heroPriority,
      inProgressAttempt,
      activeLiveClass,
      nearestLiveClass,
      latestQuizPackages,
      autoSubmittedCount: autoSubmitted.length,
    };
  }
}
