import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AttemptStatus, ContentStatus, UserRole, UserStatus } from '@prisma/client';
import * as fsp from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/catalog.module';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { JsonLoggerService } from '../common/logger/json-logger.service';
import { createGlobalValidationPipe } from '../common/pipes/validation.pipe';
import { StorageModule } from '../common/storage/storage.module';
import { toWitaDateObject } from '../common/utils/wita-time.util';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { QuizModule } from './quiz.module';
import {
  ALL_TOPICS_PASSED_MESSAGE,
  NO_REMEDIATION_VIDEO_MESSAGE,
} from './utils/scoring-remediation.util';

const ACCESS_SECRET = 'student-quiz-engine-secret-32-chars';
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

const PROG_IELTS = { id: 'prog-ielts', slug: 'ielts', name: 'IELTS', displayOrder: 5 };
const PROG_SMP = { id: 'prog-smp', slug: 'smp', name: 'SMP', displayOrder: 2 };
const SUBJ_READING = { id: 'subj-reading', programId: PROG_IELTS.id, name: 'IELTS Reading', displayOrder: 1 };
const SUBJ_SMP = { id: 'subj-smp', programId: PROG_SMP.id, name: 'Matematika SMP', displayOrder: 1 };

const TOPIC_A = { id: 'topic-a', subjectId: SUBJ_READING.id, title: 'Skimming', displayOrder: 1 };
const TOPIC_B = { id: 'topic-b', subjectId: SUBJ_READING.id, title: 'Matching Headings', displayOrder: 2 };
const TOPIC_C = { id: 'topic-c', subjectId: SUBJ_READING.id, title: 'Inference', displayOrder: 3 };
const TOPIC_Z = { id: 'topic-z', subjectId: SUBJ_READING.id, title: 'Summary Completion', displayOrder: 4 };
const TOPIC_SMP = { id: 'topic-smp', subjectId: SUBJ_SMP.id, title: 'Aljabar', displayOrder: 1 };

interface MockQuestion {
  id: string;
  topicId: string;
  passageText: string | null;
  questionText: string;
  questionImageKey: string | null;
  optionsJson: Array<{ label: string; text: string }>;
  correctOption: string;
  explanationText: string;
  explanationImageKey: string | null;
  deletedAt: Date | null;
}

interface MockPackage {
  id: string;
  programId: string;
  title: string;
  description: string | null;
  durationMinutes: number | null;
  status: ContentStatus;
  deletedAt: Date | null;
  createdAt: Date;
}

interface MockPackageQuestion {
  packageId: string;
  questionId: string;
  displayOrder: number;
}

interface MockAttempt {
  id: string;
  userId: string;
  packageId: string;
  status: AttemptStatus;
  startedAt: Date;
  expiresAt: Date | null;
  submittedAt: Date | null;
  witaDate: Date | null;
  totalScore: number | null;
  autoSubmitted: boolean;
  resultSnapshotJson: unknown;
  createdAt: Date;
}

interface MockAttemptAnswer {
  id: string;
  attemptId: string;
  questionId: string;
  selectedOption: string | null;
  answeredAt: Date;
}

interface MockVideo {
  id: string;
  topicId: string;
  title: string;
  youtubeUrl: string;
  youtubeVideoId: string;
  status: ContentStatus;
  displayOrder: number;
  createdAt: Date;
}

interface MockPdf {
  id: string;
  topicId: string;
  title: string;
  originalFilename: string;
  fileSizeBytes: number;
  status: ContentStatus;
  displayOrder: number;
  createdAt: Date;
}

describe('Student Quiz Session Engine & Smart Remediation HTTP Integration (TASK-014)', () => {
  let app: INestApplication;
  let tempStorageRoot: string;
  let student1Token: string;
  let student2Token: string;

  let questions: MockQuestion[];
  let packages: MockPackage[];
  let packageQuestions: MockPackageQuestion[];
  let attempts: MockAttempt[];
  let attemptAnswers: MockAttemptAnswer[];
  let videos: MockVideo[];
  let pdfModules: MockPdf[];

  const programs = [PROG_IELTS, PROG_SMP];
  const subjects = [SUBJ_READING, SUBJ_SMP];
  const topics = [TOPIC_A, TOPIC_B, TOPIC_C, TOPIC_Z, TOPIC_SMP];

  const usersMap = new Map([
    [
      'student-1',
      {
        id: 'student-1',
        fullName: 'Murid IELTS',
        email: 'student1@edunexa.id',
        phone: '081234567890',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    ],
    [
      'student-2',
      {
        id: 'student-2',
        fullName: 'Murid Lain',
        email: 'student2@edunexa.id',
        phone: '081234567891',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    ],
  ]);

  const studentPrograms = [
    { userId: 'student-1', programId: PROG_IELTS.id },
    { userId: 'student-2', programId: PROG_IELTS.id },
  ];

  function hydrateTopic(topicId: string) {
    const t = topics.find((item) => item.id === topicId)!;
    const s = subjects.find((item) => item.id === t.subjectId)!;
    const p = programs.find((item) => item.id === s.programId)!;
    return { ...t, subject: { ...s, program: p } };
  }

  function hydratePackage(pkg: MockPackage) {
    const program = programs.find((p) => p.id === pkg.programId)!;
    const links = packageQuestions
      .filter((pq) => pq.packageId === pkg.id)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((pq) => {
        const q = questions.find((item) => item.id === pq.questionId)!;
        return {
          ...pq,
          question: { ...q, topic: hydrateTopic(q.topicId) },
        };
      })
      .filter((pq) => pq.question.deletedAt === null);

    return { ...pkg, program, questions: links };
  }

  function hydrateAttempt(att: MockAttempt) {
    const pkg = hydratePackage(packages.find((p) => p.id === att.packageId)!);
    const ans = attemptAnswers.filter((a) => a.attemptId === att.id);
    return {
      ...att,
      package: pkg,
      answers: ans,
      _count: { answers: ans.length },
    };
  }

  function makeOpts() {
    return [
      { label: 'A', text: 'Jawaban A' },
      { label: 'B', text: 'Jawaban B' },
      { label: 'C', text: 'Jawaban C' },
      { label: 'D', text: 'Jawaban D' },
    ];
  }

  function resetData() {
    questions = [
      // Topik A (2 soal, termasuk gambar soal & gambar pembahasan pada q-a2)
      {
        id: 'q-a1',
        topicId: TOPIC_A.id,
        passageText: 'Passage A',
        questionText: 'Soal A1?',
        questionImageKey: null,
        optionsJson: makeOpts(),
        correctOption: 'A',
        explanationText: 'Pembahasan A1',
        explanationImageKey: null,
        deletedAt: null,
      },
      {
        id: 'q-a2',
        topicId: TOPIC_A.id,
        passageText: null,
        questionText: 'Soal A2 dengan gambar?',
        questionImageKey: 'soal-a2.png',
        optionsJson: makeOpts(),
        correctOption: 'A',
        explanationText: 'Pembahasan A2 dengan gambar',
        explanationImageKey: 'bahas-a2.png',
        deletedAt: null,
      },
      // Topik B (2 soal)
      {
        id: 'q-b1',
        topicId: TOPIC_B.id,
        passageText: null,
        questionText: 'Soal B1?',
        questionImageKey: null,
        optionsJson: makeOpts(),
        correctOption: 'B',
        explanationText: 'Pembahasan B1',
        explanationImageKey: null,
        deletedAt: null,
      },
      {
        id: 'q-b2',
        topicId: TOPIC_B.id,
        passageText: null,
        questionText: 'Soal B2?',
        questionImageKey: null,
        optionsJson: makeOpts(),
        correctOption: 'B',
        explanationText: 'Pembahasan B2',
        explanationImageKey: null,
        deletedAt: null,
      },
      // Topik C (2 soal)
      {
        id: 'q-c1',
        topicId: TOPIC_C.id,
        passageText: null,
        questionText: 'Soal C1?',
        questionImageKey: null,
        optionsJson: makeOpts(),
        correctOption: 'C',
        explanationText: 'Pembahasan C1',
        explanationImageKey: null,
        deletedAt: null,
      },
      {
        id: 'q-c2',
        topicId: TOPIC_C.id,
        passageText: null,
        questionText: 'Soal C2?',
        questionImageKey: null,
        optionsJson: makeOpts(),
        correctOption: 'C',
        explanationText: 'Pembahasan C2',
        explanationImageKey: null,
        deletedAt: null,
      },
      // Topik Z (1 soal — tanpa video PUBLISHED, hanya PDF PUBLISHED)
      {
        id: 'q-z1',
        topicId: TOPIC_Z.id,
        passageText: null,
        questionText: 'Soal Z1?',
        questionImageKey: null,
        optionsJson: makeOpts(),
        correctOption: 'D',
        explanationText: 'Pembahasan Z1',
        explanationImageKey: null,
        deletedAt: null,
      },
      // Topik SMP (program lain)
      {
        id: 'q-smp1',
        topicId: TOPIC_SMP.id,
        passageText: null,
        questionText: 'Soal SMP?',
        questionImageKey: null,
        optionsJson: makeOpts(),
        correctOption: 'A',
        explanationText: 'Pembahasan SMP',
        explanationImageKey: null,
        deletedAt: null,
      },
    ];

    packages = [
      {
        id: 'pkg-ielts-notimer',
        programId: PROG_IELTS.id,
        title: 'IELTS Reading Multi-Topik',
        description: 'Tanpa timer untuk uji AC-009, AC-012..AC-017',
        durationMinutes: null,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date('2026-12-26T01:00:00Z'),
      },
      {
        id: 'pkg-ielts-timed',
        programId: PROG_IELTS.id,
        title: 'IELTS Timed 5 Menit',
        description: 'Dengan timer 5 menit untuk uji AC-010',
        durationMinutes: 5,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date('2026-12-26T02:00:00Z'),
      },
      {
        id: 'pkg-ielts-fallback',
        programId: PROG_IELTS.id,
        title: 'IELTS Fallback PDF',
        description: 'Uji AC-016',
        durationMinutes: null,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date('2026-12-26T02:30:00Z'),
      },
      {
        id: 'pkg-smp-pub',
        programId: PROG_SMP.id,
        title: 'Matematika SMP #1',
        description: 'Paket SMP',
        durationMinutes: 10,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date('2026-12-26T03:00:00Z'),
      },
    ];

    packageQuestions = [
      // pkg-ielts-notimer: A1, A2, B1, B2, C1, C2
      { packageId: 'pkg-ielts-notimer', questionId: 'q-a1', displayOrder: 1 },
      { packageId: 'pkg-ielts-notimer', questionId: 'q-a2', displayOrder: 2 },
      { packageId: 'pkg-ielts-notimer', questionId: 'q-b1', displayOrder: 3 },
      { packageId: 'pkg-ielts-notimer', questionId: 'q-b2', displayOrder: 4 },
      { packageId: 'pkg-ielts-notimer', questionId: 'q-c1', displayOrder: 5 },
      { packageId: 'pkg-ielts-notimer', questionId: 'q-c2', displayOrder: 6 },
      // pkg-ielts-timed: A1, B1
      { packageId: 'pkg-ielts-timed', questionId: 'q-a1', displayOrder: 1 },
      { packageId: 'pkg-ielts-timed', questionId: 'q-b1', displayOrder: 2 },
      // pkg-ielts-fallback: Z1
      { packageId: 'pkg-ielts-fallback', questionId: 'q-z1', displayOrder: 1 },
      // pkg-smp-pub: SMP1
      { packageId: 'pkg-smp-pub', questionId: 'q-smp1', displayOrder: 1 },
    ];

    attempts = [];
    attemptAnswers = [];

    videos = [
      {
        id: 'vid-a1',
        topicId: TOPIC_A.id,
        title: 'Video Skimming 1',
        youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
        youtubeVideoId: 'dQw4w9WgXcQ',
        status: ContentStatus.PUBLISHED,
        displayOrder: 1,
        createdAt: new Date(),
      },
      {
        id: 'vid-a2',
        topicId: TOPIC_A.id,
        title: 'Video Skimming 2',
        youtubeUrl: 'https://youtu.be/M7lc1UVf-VE',
        youtubeVideoId: 'M7lc1UVf-VE',
        status: ContentStatus.PUBLISHED,
        displayOrder: 2,
        createdAt: new Date(),
      },
      {
        id: 'vid-b1-pub',
        topicId: TOPIC_B.id,
        title: 'Video Matching Terbit',
        youtubeUrl: 'https://youtu.be/aqz-KE-bpKQ',
        youtubeVideoId: 'aqz-KE-bpKQ',
        status: ContentStatus.PUBLISHED,
        displayOrder: 1,
        createdAt: new Date(),
      },
      {
        id: 'vid-b2-draft',
        topicId: TOPIC_B.id,
        title: 'Video Matching Draf',
        youtubeUrl: 'https://youtu.be/ysz5S6PUM-U',
        youtubeVideoId: 'ysz5S6PUM-U',
        status: ContentStatus.DRAFT,
        displayOrder: 2,
        createdAt: new Date(),
      },
    ];

    pdfModules = [
      {
        id: 'pdf-z1',
        topicId: TOPIC_Z.id,
        title: 'Ringkasan Summary Completion',
        originalFilename: 'summary-completion.pdf',
        fileSizeBytes: 51200,
        status: ContentStatus.PUBLISHED,
        displayOrder: 1,
        createdAt: new Date(),
      },
      {
        id: 'pdf-z2-draft',
        topicId: TOPIC_Z.id,
        title: 'Draf Summary',
        originalFilename: 'draft.pdf',
        fileSizeBytes: 10000,
        status: ContentStatus.DRAFT,
        displayOrder: 2,
        createdAt: new Date(),
      },
    ];
  }

  const prismaMock: Record<string, unknown> = {
    user: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        return usersMap.get(where.id) ?? null;
      }),
    },
    studentProgram: {
      findMany: jest.fn(async ({ where }: { where: { userId: string } }) => {
        return studentPrograms.filter((sp) => sp.userId === where.userId);
      }),
    },
    question: {
      findFirst: jest.fn(async ({ where }: { where: Record<string, unknown> }) => {
        // Simulasi query otorisasi MediaService.getImageStream
        const orKeys = (where.OR as Array<{ questionImageKey?: string; explanationImageKey?: string }>) ?? [];
        const key = orKeys[0]?.questionImageKey ?? orKeys[1]?.explanationImageKey;
        if (!key) return null;
        const found = questions.find(
          (q) => q.questionImageKey === key || q.explanationImageKey === key,
        );
        if (!found) return null;
        // Cek apakah ada attemptAnswers milik user atau paket PUBLISHED aktif
        const andCond = (where.AND as Array<{ OR?: Array<Record<string, unknown>> }>)?.[0];
        const byAttempt = andCond?.OR?.[1] as { attemptAnswers?: { some?: { attempt?: { userId?: string } } } } | undefined;
        const userId = byAttempt?.attemptAnswers?.some?.attempt?.userId;
        if (userId) {
          const hasAns = attemptAnswers.some((a) => {
            const att = attempts.find((x) => x.id === a.attemptId);
            return att?.userId === userId && a.questionId === found.id;
          });
          if (hasAns) return { id: found.id };
        }
        if (found.deletedAt === null) {
          const inPubPkg = packageQuestions.some((pq) => {
            if (pq.questionId !== found.id) return false;
            const pkg = packages.find((p) => p.id === pq.packageId);
            return (
              pkg &&
              pkg.deletedAt === null &&
              pkg.status === ContentStatus.PUBLISHED &&
              studentPrograms.some((sp) => sp.userId === userId && sp.programId === pkg.programId)
            );
          });
          if (inPubPkg) return { id: found.id };
        }
        return null;
      }),
    },
    quizPackage: {
      findMany: jest.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        return packages
          .filter((p) => {
            if (where?.deletedAt === null && p.deletedAt !== null) return false;
            if (where?.status && p.status !== where.status) return false;
            const progIn = (where?.programId as { in?: string[] } | undefined)?.in;
            if (progIn && !progIn.includes(p.programId)) return false;
            return true;
          })
          .map(hydratePackage);
      }),
      findFirst: jest.fn(async ({ where }: { where: { id: string; deletedAt?: null } }) => {
        const found = packages.find(
          (p) => p.id === where.id && (where.deletedAt !== null || p.deletedAt === null),
        );
        return found ? hydratePackage(found) : null;
      }),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const found = packages.find((p) => p.id === where.id);
        return found ? hydratePackage(found) : null;
      }),
    },
    quizPackageQuestion: {
      findMany: jest.fn(async ({ where }: { where: { packageId: string } }) => {
        return packageQuestions
          .filter((pq) => pq.packageId === where.packageId)
          .map((pq) => {
            const q = questions.find((item) => item.id === pq.questionId)!;
            return { ...pq, question: q };
          })
          .filter((pq) => pq.question.deletedAt === null);
      }),
    },
    quizAttempt: {
      count: jest.fn(
        async ({
          where,
        }: {
          where: { userId?: string; packageId?: string; status?: AttemptStatus; witaDate?: Date };
        }) => {
          return attempts.filter((a) => {
            if (where.userId && a.userId !== where.userId) return false;
            if (where.packageId && a.packageId !== where.packageId) return false;
            if (where.status && a.status !== where.status) return false;
            if (where.witaDate) {
              if (!a.witaDate || a.witaDate.getTime() !== where.witaDate.getTime()) return false;
            }
            return true;
          }).length;
        },
      ),
      findMany: jest.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        return attempts
          .filter((a) => {
            if (where?.userId && a.userId !== where.userId) return false;
            if (where?.status && a.status !== where.status) return false;
            const pkgIn = (where?.packageId as { in?: string[] } | undefined)?.in;
            if (pkgIn && !pkgIn.includes(a.packageId)) return false;
            if (where?.witaDate instanceof Date) {
              if (!a.witaDate || a.witaDate.getTime() !== where.witaDate.getTime()) return false;
            }
            const expLt = (where?.expiresAt as { lt?: Date } | undefined)?.lt;
            if (expLt) {
              if (!a.expiresAt || !(a.expiresAt.getTime() < expLt.getTime())) return false;
            }
            return true;
          })
          .sort((a, b) => (b.submittedAt?.getTime() ?? 0) - (a.submittedAt?.getTime() ?? 0))
          .map(hydrateAttempt);
      }),
      findFirst: jest.fn(
        async ({
          where,
        }: {
          where: { userId?: string; packageId?: string; status?: AttemptStatus };
        }) => {
          const found = attempts.find(
            (a) =>
              (!where.userId || a.userId === where.userId) &&
              (!where.packageId || a.packageId === where.packageId) &&
              (!where.status || a.status === where.status),
          );
          return found ? hydrateAttempt(found) : null;
        },
      ),
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const found = attempts.find((a) => a.id === where.id);
        return found ? hydrateAttempt(found) : null;
      }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created: MockAttempt = {
          id: `att-${attempts.length + 1}`,
          userId: data.userId as string,
          packageId: data.packageId as string,
          status: (data.status as AttemptStatus) ?? AttemptStatus.IN_PROGRESS,
          startedAt: (data.startedAt as Date) ?? new Date(),
          expiresAt: (data.expiresAt as Date | null) ?? null,
          submittedAt: null,
          witaDate: null,
          totalScore: null,
          autoSubmitted: false,
          resultSnapshotJson: null,
          createdAt: new Date(),
        };
        attempts.push(created);
        return hydrateAttempt(created);
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockAttempt> }) => {
          const target = attempts.find((a) => a.id === where.id)!;
          Object.assign(target, data);
          return hydrateAttempt(target);
        },
      ),
    },
    attemptAnswer: {
      upsert: jest.fn(
        async ({
          where,
          update,
          create,
        }: {
          where: { attemptId_questionId: { attemptId: string; questionId: string } };
          update: { selectedOption?: string | null; answeredAt?: Date };
          create: {
            attemptId: string;
            questionId: string;
            selectedOption: string | null;
            answeredAt?: Date;
          };
        }) => {
          const existing = attemptAnswers.find(
            (a) =>
              a.attemptId === where.attemptId_questionId.attemptId &&
              a.questionId === where.attemptId_questionId.questionId,
          );
          if (existing) {
            if (update.selectedOption !== undefined) existing.selectedOption = update.selectedOption;
            if (update.answeredAt !== undefined) existing.answeredAt = update.answeredAt;
            return existing;
          }
          const created: MockAttemptAnswer = {
            id: `ans-${attemptAnswers.length + 1}`,
            attemptId: create.attemptId,
            questionId: create.questionId,
            selectedOption: create.selectedOption,
            answeredAt: create.answeredAt ?? new Date(),
          };
          attemptAnswers.push(created);
          return created;
        },
      ),
    },
    video: {
      findMany: jest.fn(
        async ({ where }: { where: { topicId: { in: string[] }; status: ContentStatus } }) => {
          return videos
            .filter((v) => where.topicId.in.includes(v.topicId) && v.status === where.status)
            .sort((a, b) => a.displayOrder - b.displayOrder);
        },
      ),
    },
    pdfModule: {
      findMany: jest.fn(
        async ({ where }: { where: { topicId: { in: string[] }; status: ContentStatus } }) => {
          return pdfModules
            .filter((p) => where.topicId.in.includes(p.topicId) && p.status === where.status)
            .sort((a, b) => a.displayOrder - b.displayOrder);
        },
      ),
    },
    $transaction: jest.fn(async <T>(cb: (tx: Record<string, unknown>) => Promise<T>): Promise<T> =>
      cb(prismaMock),
    ),
  };

  beforeAll(async () => {
    tempStorageRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'edunexa-student-quiz-'));
    await fsp.mkdir(path.join(tempStorageRoot, 'images'), { recursive: true });
    await fsp.writeFile(path.join(tempStorageRoot, 'images', 'soal-a2.png'), VALID_PNG);
    await fsp.writeFile(path.join(tempStorageRoot, 'images', 'bahas-a2.png'), VALID_PNG);

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_ACCESS_SECRET: ACCESS_SECRET,
              JWT_REFRESH_SECRET: 'student-quiz-refresh-secret-32-chars',
              STORAGE_ROOT: tempStorageRoot,
              ADMIN_WHATSAPP_NUMBER: '6281234567890',
            }),
          ],
        }),
        PrismaModule,
        StorageModule,
        AuthModule,
        CatalogModule,
        QuizModule,
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(createGlobalValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter(new JsonLoggerService()));
    await app.init();

    const jwt = moduleRef.get(JwtService);
    const sign = (sub: string) =>
      jwt.sign({ sub, role: UserRole.STUDENT, tokenVersion: 1, type: 'access' }, { secret: ACCESS_SECRET });

    student1Token = sign('student-1');
    student2Token = sign('student-2');
  });

  beforeEach(() => {
    resetData();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
    await fsp.rm(tempStorageRoot, { recursive: true, force: true });
  });

  it('AC-008 & isolasi Program: hanya menampilkan paket IELTS aktif & menolak akses paket SMP (403)', async () => {
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/student/quizzes')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    expect(listRes.body.quizzes.map((q: { id: string }) => q.id)).not.toContain('pkg-smp-pub');
    expect(listRes.body.quizzes[0].remainingQuotaToday).toBe(3);

    await request(app.getHttpServer())
      .get('/api/v1/student/quizzes/pkg-smp-pub')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(403);
  });

  it('AC-009, AC-012, AC-014, AC-015 & keamanan kunci: auto-save, resume tanpa potong kuota, submit + Smart Remediation', async () => {
    // Start sesi baru
    const startRes = await request(app.getHttpServer())
      .post('/api/v1/student/quizzes/pkg-ielts-notimer/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    expect(startRes.body.status).toBe('IN_PROGRESS');
    expect(startRes.body.resumed).toBe(false);
    expect(startRes.body.questions).toHaveLength(6);
    // Pastikan kunci & pembahasan tidak pernah bocor saat pengerjaan
    expect(startRes.body.questions[0].correctOption).toBeUndefined();
    expect(startRes.body.questions[0].explanationText).toBeUndefined();

    const attemptId = startRes.body.attempt.id as string;

    // Auto-save tunggal (Topik A: q-a1 salah, q-a2 dibiarkan kosong -> 0%)
    await request(app.getHttpServer())
      .put(`/api/v1/student/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ questionId: 'q-a1', selectedOption: 'D' })
      .expect(200);

    // Auto-save batch (Topik B: 1/2 benar -> 50%; Topik C: 2/2 benar -> 100%)
    await request(app.getHttpServer())
      .put(`/api/v1/student/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        answers: [
          { questionId: 'q-b1', selectedOption: 'B' },
          { questionId: 'q-b2', selectedOption: 'A' },
          { questionId: 'q-c1', selectedOption: 'C' },
          { questionId: 'q-c2', selectedOption: 'C' },
        ],
      })
      .expect(200);

    // Murid lain tidak boleh menyentuh attempt student-1
    await request(app.getHttpServer())
      .put(`/api/v1/student/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${student2Token}`)
      .send({ questionId: 'q-a1', selectedOption: 'A' })
      .expect(403);

    // Resume sesi setelah aplikasi ditutup -> jawaban tetap ada & kuota masih 3/3
    const resumeRes = await request(app.getHttpServer())
      .post('/api/v1/student/quizzes/pkg-ielts-notimer/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    expect(resumeRes.body.resumed).toBe(true);
    expect(resumeRes.body.attempt.id).toBe(attemptId);
    expect(resumeRes.body.savedAnswers['q-b1']).toBe('B');

    const detailBeforeSubmit = await request(app.getHttpServer())
      .get('/api/v1/student/quizzes/pkg-ielts-notimer')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(detailBeforeSubmit.body.quota.remainingQuotaToday).toBe(3);
    expect(detailBeforeSubmit.body.ctaState).toBe('RESUME');

    // Submit kuis
    const submitRes = await request(app.getHttpServer())
      .post(`/api/v1/student/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    const result = submitRes.body.result;
    // Benar 3 dari 6 (q-b1, q-c1, q-c2) -> 50
    expect(result.summary).toMatchObject({
      totalQuestions: 6,
      correctCount: 3,
      wrongCount: 2,
      unansweredCount: 1,
      totalScore: 50,
    });
    // Remediasi: Topik A (0%) urutan 1 dengan 2 video PUBLISHED, Topik B (50%) urutan 2 dengan 1 video PUBLISHED (Draf tersembunyi), Topik C (100%) tidak masuk
    expect(result.allTopicsPassed).toBe(false);
    expect(result.remediation).toHaveLength(2);
    expect(result.remediation[0].topicId).toBe(TOPIC_A.id);
    expect(result.remediation[0].videos.map((v: { id: string }) => v.id)).toEqual(['vid-a1', 'vid-a2']);
    expect(result.remediation[1].topicId).toBe(TOPIC_B.id);
    expect(result.remediation[1].videos.map((v: { id: string }) => v.id)).toEqual(['vid-b1-pub']);
    expect(result.quota.remainingQuotaToday).toBe(2);

    // AC-013, ADR-003 & AUD-M3-003: Ubah paket ke DRAFT, edit & soft-delete soal q-a2 (yang TIDAK dijawab murid!)
    packages[0].status = ContentStatus.DRAFT;
    questions[1].questionText = 'Soal sudah diedit total';
    questions[1].questionImageKey = 'diganti.png';
    questions[1].deletedAt = new Date();

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/student/attempts/history')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(historyRes.body.history).toHaveLength(1);
    expect(historyRes.body.history[0].packageAvailable).toBe(false);

    const replayResult = await request(app.getHttpServer())
      .get(`/api/v1/student/attempts/${attemptId}/result`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    // Snapshot lama 100% utuh, canRetry false karena paket DRAFT
    expect(replayResult.body.result.canRetry).toBe(false);
    expect(replayResult.body.result.reviewItems[1].questionText).toBe('Soal A2 dengan gambar?');
    expect(replayResult.body.result.reviewItems[1].questionImagePath).toBe('/media/images/soal-a2.png');

    // AUD-M3-003: Murid tetap bisa mengakses gambar soal & pembahasan dari snapshot lama meski soal tak dijawab & gambarnya sudah diganti!
    await request(app.getHttpServer())
      .get('/api/v1/media/images/soal-a2.png')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/media/images/bahas-a2.png')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
  });

  it('AC-010: lazy auto-submit otomatis saat timer habis (PUT /answers -> 409 & POST /start -> AUTO_SUBMITTED)', async () => {
    const startRes = await request(app.getHttpServer())
      .post('/api/v1/student/quizzes/pkg-ielts-timed/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    const attemptId = startRes.body.attempt.id as string;

    // Jawab 1 soal benar sebelum waktu habis
    await request(app.getHttpServer())
      .put(`/api/v1/student/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ questionId: 'q-a1', selectedOption: 'A' })
      .expect(200);

    // Simulasikan waktu habis 1 menit lalu
    attempts[0].expiresAt = new Date(Date.now() - 60_000);

    // Auto-save ditolak 409 ATTEMPT_TIME_EXPIRED sekaligus memicu lazy auto-submit
    const expiredPut = await request(app.getHttpServer())
      .put(`/api/v1/student/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ questionId: 'q-b1', selectedOption: 'B' })
      .expect(409);

    expect(expiredPut.body.errorCode).toBe('ATTEMPT_TIME_EXPIRED');

    // Hasil sudah otomatis SUBMITTED dengan autoSubmitted = true, skor 50 (1/2)
    const resultRes = await request(app.getHttpServer())
      .get(`/api/v1/student/attempts/${attemptId}/result`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    expect(resultRes.body.result.autoSubmitted).toBe(true);
    expect(resultRes.body.result.summary.totalScore).toBe(50);
    expect(resultRes.body.result.summary.unansweredCount).toBe(1);
  });

  it('AC-011: kuota harian 3x/hari WITA — percobaan ke-4 hari sama ditolak, percobaan hari kemarin tidak mengurangi kuota', async () => {
    const nowUtc = new Date();
    const todayWita = toWitaDateObject(nowUtc);
    const yesterdayWita = toWitaDateObject(new Date(nowUtc.getTime() - 24 * 60 * 60 * 1000));

    // 2 percobaan selesai kemarin (WITA) + 3 percobaan selesai hari ini (WITA)
    for (let i = 0; i < 2; i++) {
      attempts.push({
        id: `att-yday-${i}`,
        userId: 'student-1',
        packageId: 'pkg-ielts-fallback',
        status: AttemptStatus.SUBMITTED,
        startedAt: yesterdayWita,
        expiresAt: null,
        submittedAt: yesterdayWita,
        witaDate: yesterdayWita,
        totalScore: 100,
        autoSubmitted: false,
        resultSnapshotJson: null,
        createdAt: yesterdayWita,
      });
    }

    for (let i = 0; i < 3; i++) {
      attempts.push({
        id: `att-today-${i}`,
        userId: 'student-1',
        packageId: 'pkg-ielts-fallback',
        status: AttemptStatus.SUBMITTED,
        startedAt: nowUtc,
        expiresAt: null,
        submittedAt: nowUtc,
        witaDate: todayWita,
        totalScore: 100,
        autoSubmitted: false,
        resultSnapshotJson: null,
        createdAt: nowUtc,
      });
    }

    const detail = await request(app.getHttpServer())
      .get('/api/v1/student/quizzes/pkg-ielts-fallback')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(detail.body.quota.usedQuotaToday).toBe(3);
    expect(detail.body.quota.remainingQuotaToday).toBe(0);
    expect(detail.body.ctaState).toBe('QUOTA_EXCEEDED');

    const startBlocked = await request(app.getHttpServer())
      .post('/api/v1/student/quizzes/pkg-ielts-fallback/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(400);
    expect(startBlocked.body.errorCode).toBe('DAILY_QUOTA_EXCEEDED');
  });

  it('AC-016 & AC-017: fallback PDF untuk topik lemah tanpa video & apresiasi bila semua topik >= 60%', async () => {
    // 1) AC-016: Jawab salah di pkg-ielts-fallback (Topik Z: 0 video PUBLISHED, 1 PDF PUBLISHED)
    const start1 = await request(app.getHttpServer())
      .post('/api/v1/student/quizzes/pkg-ielts-fallback/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const att1 = start1.body.attempt.id as string;

    const sub1 = await request(app.getHttpServer())
      .post(`/api/v1/student/attempts/${att1}/submit`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    expect(sub1.body.result.remediation).toHaveLength(1);
    expect(sub1.body.result.remediation[0].hasVideos).toBe(false);
    expect(sub1.body.result.remediation[0].fallbackMessage).toBe(NO_REMEDIATION_VIDEO_MESSAGE);
    expect(sub1.body.result.remediation[0].pdfModules.map((p: { id: string }) => p.id)).toEqual([
      'pdf-z1',
    ]);

    // 2) AC-017: Jawab benar di percobaan kedua -> 100% -> pesan apresiasi & remediasi kosong
    const start2 = await request(app.getHttpServer())
      .post('/api/v1/student/quizzes/pkg-ielts-fallback/start')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const att2 = start2.body.attempt.id as string;

    await request(app.getHttpServer())
      .put(`/api/v1/student/attempts/${att2}/answers`)
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ questionId: 'q-z1', selectedOption: 'D' })
      .expect(200);

    const sub2 = await request(app.getHttpServer())
      .post(`/api/v1/student/attempts/${att2}/submit`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    expect(sub2.body.result.allTopicsPassed).toBe(true);
    expect(sub2.body.result.appreciationMessage).toBe(ALL_TOPICS_PASSED_MESSAGE);
    expect(sub2.body.result.remediation).toEqual([]);
  });

  it('AUD-M4A-001: double-tap konkuren POST /start hanya membuat tepat 1 sesi IN_PROGRESS', async () => {
    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/student/quizzes/pkg-ielts-fallback/start')
        .set('Authorization', `Bearer ${student1Token}`),
      request(app.getHttpServer())
        .post('/api/v1/student/quizzes/pkg-ielts-fallback/start')
        .set('Authorization', `Bearer ${student1Token}`),
    ]);

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res1.body.attempt.id).toBe(res2.body.attempt.id);
    expect([res1.body.resumed, res2.body.resumed].sort()).toEqual([false, true]);
    const inProgressCount = attempts.filter(
      (a) =>
        a.userId === 'student-1' &&
        a.packageId === 'pkg-ielts-fallback' &&
        a.status === AttemptStatus.IN_PROGRESS,
    ).length;
    expect(inProgressCount).toBe(1);
  });
});
