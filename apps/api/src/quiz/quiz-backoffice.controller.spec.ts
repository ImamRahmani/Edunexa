import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ContentStatus, UserRole, UserStatus } from '@prisma/client';
import * as fsp from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { JsonLoggerService } from '../common/logger/json-logger.service';
import { createGlobalValidationPipe } from '../common/pipes/validation.pipe';
import { StorageModule } from '../common/storage/storage.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { QuizModule } from './quiz.module';

const ACCESS_SECRET = 'quiz-backoffice-test-secret-32-chars';

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const VALID_JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const FAKE_IMAGE_BYTES = Buffer.from('PK\x03\x04fake-docx-content', 'utf8');

const PROG_IELTS = {
  id: 'prog-ielts',
  slug: 'ielts',
  name: 'IELTS',
  displayOrder: 5,
};
const PROG_SMA = {
  id: 'prog-sma',
  slug: 'sma',
  name: 'SMA',
  displayOrder: 3,
};

const SUBJ_READING = {
  id: 'subj-reading',
  programId: PROG_IELTS.id,
  name: 'IELTS Reading',
  displayOrder: 1,
};
const SUBJ_MATH = {
  id: 'subj-math',
  programId: PROG_SMA.id,
  name: 'Matematika SMA',
  displayOrder: 1,
};

const TOPIC_SKIMMING = {
  id: 'topic-skimming',
  subjectId: SUBJ_READING.id,
  title: 'Skimming & Scanning',
  displayOrder: 1,
};
const TOPIC_TFNG = {
  id: 'topic-tfng',
  subjectId: SUBJ_READING.id,
  title: 'True False Not Given',
  displayOrder: 2,
};
const TOPIC_LIMIT = {
  id: 'topic-limit',
  subjectId: SUBJ_MATH.id,
  title: 'Limit Fungsi',
  displayOrder: 1,
};

interface MockQuestion {
  id: string;
  topicId: string;
  passageText: string | null;
  questionText: string;
  questionImageKey: string | null;
  optionsJson: unknown;
  correctOption: string;
  explanationText: string;
  explanationImageKey: string | null;
  createdById: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockPackage {
  id: string;
  programId: string;
  title: string;
  description: string | null;
  durationMinutes: number | null;
  status: ContentStatus;
  createdById: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockPackageQuestion {
  packageId: string;
  questionId: string;
  displayOrder: number;
}

describe('QuizModule Backoffice CRUD HTTP Integration (TASK-013)', () => {
  let app: INestApplication;
  let tempStorageRoot: string;
  let adminToken: string;
  let tentorAToken: string;
  let tentorBToken: string;
  let studentToken: string;

  let questions: MockQuestion[];
  let packages: MockPackage[];
  let packageQuestions: MockPackageQuestion[];

  const programs = [PROG_IELTS, PROG_SMA];
  const subjects = [SUBJ_READING, SUBJ_MATH];
  const topics = [TOPIC_SKIMMING, TOPIC_TFNG, TOPIC_LIMIT];

  const usersMap = new Map([
    [
      'admin-1',
      {
        id: 'admin-1',
        fullName: 'Admin Edunexa',
        email: 'admin@edunexa.id',
        phone: null,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    ],
    [
      'tentor-a',
      {
        id: 'tentor-a',
        fullName: 'Tentor A',
        email: 'tentora@edunexa.id',
        phone: null,
        role: UserRole.TENTOR,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    ],
    [
      'tentor-b',
      {
        id: 'tentor-b',
        fullName: 'Tentor B',
        email: 'tentorb@edunexa.id',
        phone: null,
        role: UserRole.TENTOR,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    ],
    [
      'student-1',
      {
        id: 'student-1',
        fullName: 'Murid Satu',
        email: 'murid@edunexa.id',
        phone: '081234567890',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    ],
  ]);

  function hydrateTopic(topicId: string) {
    const t = topics.find((item) => item.id === topicId)!;
    const s = subjects.find((item) => item.id === t.subjectId)!;
    const p = programs.find((item) => item.id === s.programId)!;
    return {
      ...t,
      subject: {
        ...s,
        program: p,
      },
    };
  }

  function hydrateQuestion(q: MockQuestion) {
    const creator = usersMap.get(q.createdById)!;
    const pqLinks = packageQuestions.filter((pq) => pq.questionId === q.id);
    return {
      ...q,
      topic: hydrateTopic(q.topicId),
      createdBy: { id: creator.id, fullName: creator.fullName, role: creator.role },
      packageQuestions: pqLinks.map((link) => ({
        ...link,
        package: packages.find((p) => p.id === link.packageId)!,
      })),
      _count: { packageQuestions: pqLinks.length },
    };
  }

  function hydratePackage(pkg: MockPackage) {
    const program = programs.find((p) => p.id === pkg.programId)!;
    const creator = usersMap.get(pkg.createdById)!;
    const links = packageQuestions
      .filter((pq) => pq.packageId === pkg.id)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((pq) => ({
        ...pq,
        question: hydrateQuestion(questions.find((q) => q.id === pq.questionId)!),
      }))
      .filter((pq) => pq.question.deletedAt === null);

    return {
      ...pkg,
      program,
      createdBy: { id: creator.id, fullName: creator.fullName, role: creator.role },
      questions: links,
    };
  }

  function resetData() {
    questions = [
      {
        id: 'q-tentor-a',
        topicId: TOPIC_SKIMMING.id,
        passageText: 'Short IELTS reading passage...',
        questionText: 'What is the main idea of paragraph 1?',
        questionImageKey: null,
        optionsJson: [
          { label: 'A', text: 'History of aviation' },
          { label: 'B', text: 'Climate patterns' },
          { label: 'C', text: 'Urban transport' },
          { label: 'D', text: 'Ocean biodiversity' },
        ],
        correctOption: 'A',
        explanationText: 'Look at the topic sentence in paragraph 1.',
        explanationImageKey: null,
        createdById: 'tentor-a',
        deletedAt: null,
        createdAt: new Date('2026-12-26T01:00:00Z'),
        updatedAt: new Date('2026-12-26T01:00:00Z'),
      },
      {
        id: 'q-sma-limit',
        topicId: TOPIC_LIMIT.id,
        passageText: null,
        questionText: 'Hitung nilai lim x->2 (x^2 - 4)/(x - 2).',
        questionImageKey: null,
        optionsJson: [
          { label: 'A', text: '0' },
          { label: 'B', text: '2' },
          { label: 'C', text: '4' },
          { label: 'D', text: '8' },
        ],
        correctOption: 'C',
        explanationText: 'Faktorkan pembilang menjadi (x-2)(x+2) lalu substitusi x=2.',
        explanationImageKey: null,
        createdById: 'admin-1',
        deletedAt: null,
        createdAt: new Date('2026-12-26T01:05:00Z'),
        updatedAt: new Date('2026-12-26T01:05:00Z'),
      },
    ];
    packages = [];
    packageQuestions = [];
  }

  const prismaMock: Record<string, unknown> = {
    user: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        return usersMap.get(where.id) ?? null;
      }),
    },
    program: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        return programs.find((p) => p.id === where.id) ?? null;
      }),
    },
    topic: {
      findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
        const found = topics.find((t) => t.id === where.id);
        return found ? hydrateTopic(found.id) : null;
      }),
    },
    question: {
      findMany: jest.fn(
        async ({ where }: { where?: Record<string, unknown> } = {}) => {
          return questions
            .filter((q) => {
              if (where?.deletedAt === null && q.deletedAt !== null) return false;
              const idFilter = where?.id as { in?: string[] } | undefined;
              if (idFilter?.in && !idFilter.in.includes(q.id)) return false;
              if (where?.topicId && q.topicId !== where.topicId) return false;
              if (where?.createdById && q.createdById !== where.createdById) return false;
              const topicFilter = where?.topic as
                | { subjectId?: string; subject?: { programId?: string } }
                | undefined;
              if (topicFilter) {
                const ht = hydrateTopic(q.topicId);
                if (topicFilter.subjectId && ht.subjectId !== topicFilter.subjectId) return false;
                if (
                  topicFilter.subject?.programId &&
                  ht.subject.programId !== topicFilter.subject.programId
                ) {
                  return false;
                }
              }
              return true;
            })
            .map(hydrateQuestion);
        },
      ),
      findFirst: jest.fn(
        async ({ where }: { where: { id: string; deletedAt?: null } }) => {
          const found = questions.find(
            (q) => q.id === where.id && (where.deletedAt !== null || q.deletedAt === null),
          );
          return found ? hydrateQuestion(found) : null;
        },
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created: MockQuestion = {
          id: `q-${questions.length + 1}`,
          topicId: data.topicId as string,
          passageText: (data.passageText as string | null) ?? null,
          questionText: data.questionText as string,
          questionImageKey: (data.questionImageKey as string | null) ?? null,
          optionsJson: data.optionsJson,
          correctOption: data.correctOption as string,
          explanationText: data.explanationText as string,
          explanationImageKey: (data.explanationImageKey as string | null) ?? null,
          createdById: data.createdById as string,
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        questions.push(created);
        return hydrateQuestion(created);
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Partial<MockQuestion> }) => {
          const target = questions.find((q) => q.id === where.id)!;
          Object.assign(target, data, { updatedAt: new Date() });
          return hydrateQuestion(target);
        },
      ),
    },
    quizPackage: {
      findMany: jest.fn(async ({ where }: { where?: Record<string, unknown> } = {}) => {
        return packages
          .filter((p) => {
            if (where?.deletedAt === null && p.deletedAt !== null) return false;
            if (where?.programId && p.programId !== where.programId) return false;
            if (where?.status && p.status !== where.status) return false;
            if (where?.createdById && p.createdById !== where.createdById) return false;
            return true;
          })
          .map(hydratePackage);
      }),
      findFirst: jest.fn(
        async ({
          where,
        }: {
          where: { id: string; deletedAt?: null; status?: ContentStatus };
        }) => {
          const found = packages.find(
            (p) =>
              p.id === where.id &&
              (where.deletedAt !== null || p.deletedAt === null) &&
              (!where.status || p.status === where.status),
          );
          return found ? hydratePackage(found) : null;
        },
      ),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const created: MockPackage = {
          id: `pkg-${packages.length + 1}`,
          programId: data.programId as string,
          title: data.title as string,
          description: (data.description as string | null) ?? null,
          durationMinutes: (data.durationMinutes as number | null) ?? null,
          status: (data.status as ContentStatus) ?? ContentStatus.DRAFT,
          createdById: data.createdById as string,
          deletedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        packages.push(created);
        const nested = data.questions as
          | { create?: Array<{ questionId: string; displayOrder: number }> }
          | undefined;
        if (nested?.create) {
          for (const item of nested.create) {
            packageQuestions.push({
              packageId: created.id,
              questionId: item.questionId,
              displayOrder: item.displayOrder,
            });
          }
        }
        return hydratePackage(created);
      }),
      update: jest.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const target = packages.find((p) => p.id === where.id)!;
          const { questions: nestedQuestions, ...rest } = data;
          Object.assign(target, rest, { updatedAt: new Date() });
          const nested = nestedQuestions as
            | { create?: Array<{ questionId: string; displayOrder: number }> }
            | undefined;
          if (nested?.create) {
            for (const item of nested.create) {
              packageQuestions.push({
                packageId: target.id,
                questionId: item.questionId,
                displayOrder: item.displayOrder,
              });
            }
          }
          return hydratePackage(target);
        },
      ),
    },
    quizPackageQuestion: {
      findMany: jest.fn(async ({ where }: { where: { questionId?: string } }) => {
        return packageQuestions.filter(
          (pq) => !where.questionId || pq.questionId === where.questionId,
        );
      }),
      deleteMany: jest.fn(
        async ({ where }: { where: { packageId?: string; questionId?: string } }) => {
          const before = packageQuestions.length;
          packageQuestions = packageQuestions.filter((pq) => {
            if (where.packageId && pq.packageId === where.packageId) return false;
            if (where.questionId && pq.questionId === where.questionId) return false;
            return true;
          });
          return { count: before - packageQuestions.length };
        },
      ),
      count: jest.fn(async ({ where }: { where: { packageId: string } }) => {
        return packageQuestions.filter((pq) => {
          if (pq.packageId !== where.packageId) return false;
          const q = questions.find((item) => item.id === pq.questionId);
          return Boolean(q && q.deletedAt === null);
        }).length;
      }),
    },
    attemptAnswer: {
      count: jest.fn(async () => 0),
    },
    $transaction: jest.fn(async <T>(cb: (tx: Record<string, unknown>) => Promise<T>): Promise<T> =>
      cb(prismaMock),
    ),
  };

  beforeAll(async () => {
    tempStorageRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'edunexa-quiz-test-'));

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              JWT_ACCESS_SECRET: ACCESS_SECRET,
              JWT_REFRESH_SECRET: 'quiz-refresh-secret-32-characters-long',
              STORAGE_ROOT: tempStorageRoot,
              ADMIN_WHATSAPP_NUMBER: '6281234567890',
            }),
          ],
        }),
        PrismaModule,
        StorageModule,
        AuthModule,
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
    const sign = (sub: string, role: UserRole) =>
      jwt.sign({ sub, role, tokenVersion: 1, type: 'access' }, { secret: ACCESS_SECRET });

    adminToken = sign('admin-1', UserRole.ADMIN);
    tentorAToken = sign('tentor-a', UserRole.TENTOR);
    tentorBToken = sign('tentor-b', UserRole.TENTOR);
    studentToken = sign('student-1', UserRole.STUDENT);
  });

  beforeEach(() => {
    resetData();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
    await fsp.rm(tempStorageRoot, { recursive: true, force: true });
  });

  describe('Bank Soal (/backoffice/questions — AC-024, BR-003, BR-005, BR-006)', () => {
    it('menolak Murid mengakses endpoint Bank Soal (403)', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/backoffice/questions')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);
    });

    it('AC-024: menolak soal tanpa tag Topik (400 + fieldErrors.topicId)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/backoffice/questions')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .send({
          questionText: 'Soal tanpa topik?',
          options: [
            { label: 'A', text: '1' },
            { label: 'B', text: '2' },
            { label: 'C', text: '3' },
            { label: 'D', text: '4' },
          ],
          correctOption: 'A',
          explanationText: 'Pembahasan singkat.',
        })
        .expect(400);

      expect(res.body.fieldErrors).toHaveProperty('topicId');
    });

    it('AC-024: menolak gambar soal berukuran 2.5 MB (> 2 MB) dengan 400 FILE_TOO_LARGE', async () => {
      const oversizedPng = Buffer.concat([VALID_PNG_BYTES, Buffer.alloc(2.5 * 1024 * 1024)]);

      const res = await request(app.getHttpServer())
        .post('/api/v1/backoffice/questions')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .field('topicId', TOPIC_TFNG.id)
        .field('questionText', 'Perhatikan grafik berikut.')
        .field(
          'options',
          JSON.stringify([
            { label: 'A', text: 'True' },
            { label: 'B', text: 'False' },
            { label: 'C', text: 'Not Given' },
            { label: 'D', text: 'Unknown' },
          ]),
        )
        .field('correctOption', 'A')
        .field('explanationText', 'Grafik menunjukkan kenaikan tajam.')
        .attach('questionImage', oversizedPng, 'grafik-besar.png')
        .expect(400);

      expect(res.body.errorCode).toBe('FILE_TOO_LARGE');
      expect(res.body.fieldErrors).toHaveProperty('questionImage');
    });

    it('BR-005: menolak file palsu (.docx di-rename .jpg) melalui validasi magic bytes', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/backoffice/questions')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .field('topicId', TOPIC_TFNG.id)
        .field('questionText', 'Soal dengan gambar pembahasan palsu.')
        .field(
          'options',
          JSON.stringify([
            { label: 'A', text: 'Opsi 1' },
            { label: 'B', text: 'Opsi 2' },
            { label: 'C', text: 'Opsi 3' },
            { label: 'D', text: 'Opsi 4' },
          ]),
        )
        .field('correctOption', 'B')
        .field('explanationText', 'Lihat gambar.')
        .attach('explanationImage', FAKE_IMAGE_BYTES, 'palsu.jpg')
        .expect(400);

      expect(res.body.errorCode).toBe('INVALID_FILE_SIGNATURE');
      expect(res.body.fieldErrors).toHaveProperty('explanationImage');
    });

    it('membuat soal 5 opsi dengan passage panjang & 2 gambar valid (JPEG & PNG)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/backoffice/questions')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .field('topicId', TOPIC_TFNG.id)
        .field('passageText', 'Paragraph 1: The industrial revolution reshaped urban transport.')
        .field('questionText', 'Does the passage mention railways?')
        .field(
          'options',
          JSON.stringify([
            { label: 'A', text: 'True' },
            { label: 'B', text: 'False' },
            { label: 'C', text: 'Not Given' },
            { label: 'D', text: 'Partially True' },
            { label: 'E', text: 'Irrelevant' },
          ]),
        )
        .field('correctOption', 'E')
        .field('explanationText', 'Langkah 1: Pindai kata kunci. Langkah 2: Tidak ditemukan.')
        .attach('questionImage', VALID_JPEG_BYTES, 'soal.jpg')
        .attach('explanationImage', VALID_PNG_BYTES, 'bahas.png')
        .expect(201);

      expect(res.body.question.optionCount).toBe(5);
      expect(res.body.question.correctOption).toBe('E');
      expect(res.body.question.questionImagePath).toMatch(/^\/media\/images\/.+\.jpg$/);
      expect(res.body.question.explanationImagePath).toMatch(/^\/media\/images\/.+\.png$/);
      expect(res.body.question.isOwnedByMe).toBe(true);
    });

    it('BR-003: isolasi kepemilikan Tentor (Tentor B -> 403, Admin -> 200)', async () => {
      await request(app.getHttpServer())
        .patch('/api/v1/backoffice/questions/q-tentor-a')
        .set('Authorization', `Bearer ${tentorBToken}`)
        .send({ questionText: 'Percobaan ubah milik orang lain' })
        .expect(403);

      await request(app.getHttpServer())
        .delete('/api/v1/backoffice/questions/q-tentor-a')
        .set('Authorization', `Bearer ${tentorBToken}`)
        .expect(403);

      const adminEdit = await request(app.getHttpServer())
        .patch('/api/v1/backoffice/questions/q-tentor-a')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ questionText: 'Diperbarui oleh Admin' })
        .expect(200);

      expect(adminEdit.body.question.questionText).toBe('Diperbarui oleh Admin');
    });
  });

  describe('Paket Latihan (/backoffice/quiz-packages — AC-025, BR-006, BR-007)', () => {
    it('AC-025: menolak buat/terbit paket dengan 0 soal (400 PACKAGE_EMPTY_QUESTIONS)', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/backoffice/quiz-packages')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          programId: PROG_IELTS.id,
          title: 'IELTS Reading Kosong',
          status: ContentStatus.PUBLISHED,
          questionIds: [],
        })
        .expect(400);

      expect(createRes.body.errorCode).toBe('PACKAGE_EMPTY_QUESTIONS');

      // Buat sebagai DRAFT diperbolehkan dengan 0 soal
      const draftRes = await request(app.getHttpServer())
        .post('/api/v1/backoffice/quiz-packages')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          programId: PROG_IELTS.id,
          title: 'IELTS Reading Draf Awal',
          status: ContentStatus.DRAFT,
          questionIds: [],
        })
        .expect(201);

      expect(draftRes.body.quizPackage.status).toBe(ContentStatus.DRAFT);
      expect(draftRes.body.quizPackage.canPublish).toBe(false);

      // Transisi ke PUBLISHED saat masih 0 soal wajib ditolak
      const publishRes = await request(app.getHttpServer())
        .patch(`/api/v1/backoffice/quiz-packages/${draftRes.body.quizPackage.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: ContentStatus.PUBLISHED })
        .expect(400);

      expect(publishRes.body.errorCode).toBe('PACKAGE_EMPTY_QUESTIONS');
    });

    it('BR-007: menolak timer 0 atau bukan bilangan bulat; menerima null atau integer >= 1', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/backoffice/quiz-packages')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .send({
          programId: PROG_IELTS.id,
          title: 'Timer Nol',
          durationMinutes: 0,
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/backoffice/quiz-packages')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .send({
          programId: PROG_IELTS.id,
          title: 'Timer Desimal',
          durationMinutes: 1.5,
        })
        .expect(400);

      const noTimerRes = await request(app.getHttpServer())
        .post('/api/v1/backoffice/quiz-packages')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .send({
          programId: PROG_IELTS.id,
          title: 'Paket Tanpa Timer',
          durationMinutes: null,
          questionIds: ['q-tentor-a'],
          status: ContentStatus.PUBLISHED,
        })
        .expect(201);

      expect(noTimerRes.body.quizPackage.durationMinutes).toBeNull();
      expect(noTimerRes.body.quizPackage.status).toBe(ContentStatus.PUBLISHED);
    });

    it('menolak soal dari Program berbeda dalam satu paket (400 QUESTION_PROGRAM_MISMATCH)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/backoffice/quiz-packages')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          programId: PROG_IELTS.id,
          title: 'Paket Campur Program',
          questionIds: ['q-tentor-a', 'q-sma-limit'],
          status: ContentStatus.DRAFT,
        })
        .expect(400);

      expect(res.body.errorCode).toBe('QUESTION_PROGRAM_MISMATCH');
      expect(res.body.fieldErrors).toHaveProperty('questionIds');
    });

    it('menegakkan kepemilikan Tentor, soft delete paket, dan auto-DRAFT saat soal terakhir dihapus', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/backoffice/quiz-packages')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .send({
          programId: PROG_IELTS.id,
          title: 'Paket IELTS Reading #1',
          durationMinutes: 15,
          questionIds: ['q-tentor-a'],
          status: ContentStatus.PUBLISHED,
        })
        .expect(201);

      const pkgId = created.body.quizPackage.id;

      // Tentor B tidak boleh ubah/hapus paket milik Tentor A
      await request(app.getHttpServer())
        .patch(`/api/v1/backoffice/quiz-packages/${pkgId}`)
        .set('Authorization', `Bearer ${tentorBToken}`)
        .send({ title: 'Diubah Tentor B' })
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/v1/backoffice/quiz-packages/${pkgId}`)
        .set('Authorization', `Bearer ${tentorBToken}`)
        .expect(403);

      // Soft-delete soal satu-satunya pada paket PUBLISHED -> paket otomatis turun ke DRAFT
      await request(app.getHttpServer())
        .delete('/api/v1/backoffice/questions/q-tentor-a')
        .set('Authorization', `Bearer ${tentorAToken}`)
        .expect(200);

      const afterDeleteQuestion = await request(app.getHttpServer())
        .get(`/api/v1/backoffice/quiz-packages/${pkgId}`)
        .set('Authorization', `Bearer ${tentorAToken}`)
        .expect(200);

      expect(afterDeleteQuestion.body.quizPackage.status).toBe(ContentStatus.DRAFT);
      expect(afterDeleteQuestion.body.quizPackage.questionCount).toBe(0);

      // Soft-delete paket oleh Tentor A
      await request(app.getHttpServer())
        .delete(`/api/v1/backoffice/quiz-packages/${pkgId}`)
        .set('Authorization', `Bearer ${tentorAToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .get(`/api/v1/backoffice/quiz-packages/${pkgId}`)
        .set('Authorization', `Bearer ${tentorAToken}`)
        .expect(404);
    });
  });
});
