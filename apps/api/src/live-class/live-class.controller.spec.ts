import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AttemptStatus, ContentStatus, UserRole, UserStatus } from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { JsonLoggerService } from '../common/logger/json-logger.service';
import { createGlobalValidationPipe } from '../common/pipes/validation.pipe';
import { StorageModule } from '../common/storage/storage.module';
import { parseWitaDateTimeToUtc, toWitaDateObject } from '../common/utils/wita-time.util';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { QuizModule } from '../quiz/quiz.module';
import { StudentQuizService } from '../quiz/services/student-quiz.service';
import { LiveClassModule } from './live-class.module';

const ACCESS_SECRET = 'live-class-test-secret-32-chars!!';

const PROG_EN = { id: 'prog-en', slug: 'bahasa-inggris', name: 'Bahasa Inggris', displayOrder: 4 };
const PROG_SD = { id: 'prog-sd', slug: 'sd', name: 'SD', displayOrder: 1 };
const PROG_IELTS = { id: 'prog-ielts', slug: 'ielts', name: 'IELTS', displayOrder: 5 };

interface MockLiveClass {
  id: string;
  programId: string;
  title: string;
  instructorName: string;
  startAt: Date;
  endAt: Date;
  zoomUrl: string;
  meetingId: string | null;
  passcode: string | null;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MockQuizPackage {
  id: string;
  programId: string;
  title: string;
  durationMinutes: number | null;
  status: ContentStatus;
  deletedAt: Date | null;
  createdAt: Date;
  questionIds: string[];
}

interface MockAttempt {
  id: string;
  userId: string;
  packageId: string;
  status: AttemptStatus;
  startedAt: Date;
  updatedAt: Date;
  expiresAt: Date | null;
  submittedAt: Date | null;
  witaDate: Date | null;
  answeredQuestionIds: string[];
}

describe('LiveClassModule & StudentHome API HTTP Integration (TASK-018)', () => {
  let app: INestApplication;
  let adminToken: string;
  let tentor1Token: string;
  let tentor2Token: string;
  let studentToken: string;

  let liveClasses: MockLiveClass[];
  let quizPackages: MockQuizPackage[];
  let attempts: MockAttempt[];
  let autoSubmitSpy: jest.SpyInstance;

  const usersById: Record<
    string,
    { id: string; fullName: string; email: string; role: UserRole; status: UserStatus; tokenVersion: number }
  > = {
    'admin-1': {
      id: 'admin-1',
      fullName: 'Admin Edunexa',
      email: 'admin@edunexa.id',
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
    },
    'tentor-1': {
      id: 'tentor-1',
      fullName: 'Tentor Satu',
      email: 'tentor1@edunexa.id',
      role: UserRole.TENTOR,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
    },
    'tentor-2': {
      id: 'tentor-2',
      fullName: 'Tentor Dua',
      email: 'tentor2@edunexa.id',
      role: UserRole.TENTOR,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
    },
    'student-1': {
      id: 'student-1',
      fullName: 'Aulia Murid',
      email: 'aulia@edunexa.id',
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
      tokenVersion: 1,
    },
  };

  const programsById = new Map([
    [PROG_EN.id, PROG_EN],
    [PROG_SD.id, PROG_SD],
    [PROG_IELTS.id, PROG_IELTS],
  ]);

  const studentProgramIds: Record<string, string[]> = {
    'student-1': [PROG_EN.id],
  };

  function enrichLiveClass(record: MockLiveClass) {
    const program = programsById.get(record.programId)!;
    const creator = usersById[record.createdById];
    return {
      ...record,
      program,
      createdBy: { id: creator.id, fullName: creator.fullName, role: creator.role },
    };
  }

  function filterLiveClasses(where: Record<string, any> | undefined): MockLiveClass[] {
    let list = [...liveClasses];
    if (!where) return list;

    if (where.programId) {
      if (typeof where.programId === 'string') {
        list = list.filter((item) => item.programId === where.programId);
      } else if (where.programId.in) {
        const allowed = new Set<string>(where.programId.in);
        list = list.filter((item) => allowed.has(item.programId));
      }
    }

    if (where.endAt) {
      if (where.endAt.gte) {
        const min = new Date(where.endAt.gte).getTime();
        list = list.filter((item) => item.endAt.getTime() >= min);
      }
      if (where.endAt.lt) {
        const max = new Date(where.endAt.lt).getTime();
        list = list.filter((item) => item.endAt.getTime() < max);
      }
    }

    if (where.OR) {
      list = list.filter((item) =>
        where.OR.some((clause: Record<string, { contains?: string }>) => {
          if (clause.title?.contains) {
            return item.title.toLowerCase().includes(clause.title.contains.toLowerCase());
          }
          if (clause.instructorName?.contains) {
            return item.instructorName
              .toLowerCase()
              .includes(clause.instructorName.contains.toLowerCase());
          }
          return false;
        }),
      );
    }

    return list;
  }

  const prismaMock = {
    user: {
      findUnique: jest.fn(({ where }: { where: { id?: string } }) => {
        if (!where.id) return Promise.resolve(null);
        return Promise.resolve(usersById[where.id] ?? null);
      }),
    },
    program: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) => {
        return Promise.resolve(programsById.get(where.id) ?? null);
      }),
    },
    studentProgram: {
      findMany: jest.fn(({ where }: { where: { userId: string } }) => {
        const ids = studentProgramIds[where.userId] ?? [];
        return Promise.resolve(
          ids
            .map((programId) => ({
              userId: where.userId,
              programId,
              program: programsById.get(programId)!,
            }))
            .sort((a, b) => a.program.displayOrder - b.program.displayOrder),
        );
      }),
    },
    liveClass: {
      findMany: jest.fn(({ where, orderBy }: { where?: Record<string, any>; orderBy?: Array<Record<string, 'asc' | 'desc'>> }) => {
        const list = filterLiveClasses(where);
        if (orderBy && orderBy.length > 0) {
          const first = orderBy[0];
          if (first.startAt) {
            list.sort((a, b) =>
              first.startAt === 'asc'
                ? a.startAt.getTime() - b.startAt.getTime()
                : b.startAt.getTime() - a.startAt.getTime(),
            );
          } else if (first.endAt) {
            list.sort((a, b) =>
              first.endAt === 'asc'
                ? a.endAt.getTime() - b.endAt.getTime()
                : b.endAt.getTime() - a.endAt.getTime(),
            );
          }
        }
        return Promise.resolve(list.map(enrichLiveClass));
      }),
      count: jest.fn(({ where }: { where?: Record<string, any> }) => {
        return Promise.resolve(filterLiveClasses(where).length);
      }),
      findUnique: jest.fn(({ where }: { where: { id: string } }) => {
        const found = liveClasses.find((item) => item.id === where.id);
        return Promise.resolve(found ? enrichLiveClass(found) : null);
      }),
      create: jest.fn(({ data }: { data: any }) => {
        const now = new Date();
        const created: MockLiveClass = {
          id: `lc-${liveClasses.length + 1}`,
          programId: data.programId,
          title: data.title,
          instructorName: data.instructorName,
          startAt: data.startAt,
          endAt: data.endAt,
          zoomUrl: data.zoomUrl,
          meetingId: data.meetingId ?? null,
          passcode: data.passcode ?? null,
          createdById: data.createdById,
          createdAt: now,
          updatedAt: now,
        };
        liveClasses.push(created);
        return Promise.resolve(enrichLiveClass(created));
      }),
      update: jest.fn(({ where, data }: { where: { id: string }; data: any }) => {
        const idx = liveClasses.findIndex((item) => item.id === where.id);
        if (idx === -1) return Promise.resolve(null);
        liveClasses[idx] = {
          ...liveClasses[idx],
          ...data,
          updatedAt: new Date(),
        };
        return Promise.resolve(enrichLiveClass(liveClasses[idx]));
      }),
      delete: jest.fn(({ where }: { where: { id: string } }) => {
        const idx = liveClasses.findIndex((item) => item.id === where.id);
        const [removed] = liveClasses.splice(idx, 1);
        return Promise.resolve(removed);
      }),
    },
    quizPackage: {
      findMany: jest.fn(({ where, take }: { where?: Record<string, any>; take?: number }) => {
        let list = quizPackages.filter((pkg) => {
          if (where?.deletedAt === null && pkg.deletedAt !== null) return false;
          if (where?.status && pkg.status !== where.status) return false;
          if (where?.programId?.in && !where.programId.in.includes(pkg.programId)) return false;
          return true;
        });
        list = [...list].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        if (take) list = list.slice(0, take);
        return Promise.resolve(
          list.map((pkg) => ({
            ...pkg,
            program: programsById.get(pkg.programId)!,
            questions: pkg.questionIds.map((qId) => ({ questionId: qId })),
          })),
        );
      }),
    },
    quizAttempt: {
      findMany: jest.fn(({ where }: { where?: Record<string, any> }) => {
        const filtered = attempts.filter((att) => {
          if (where?.userId && att.userId !== where.userId) return false;
          if (where?.status && att.status !== where.status) return false;
          if (where?.packageId?.in && !where.packageId.in.includes(att.packageId)) return false;
          if (where?.witaDate) {
            const target = new Date(where.witaDate).toISOString().slice(0, 10);
            const current = att.witaDate ? att.witaDate.toISOString().slice(0, 10) : null;
            if (current !== target) return false;
          }
          if (where?.package) {
            const pkg = quizPackages.find((p) => p.id === att.packageId);
            if (!pkg) return false;
            if (where.package.deletedAt === null && pkg.deletedAt !== null) return false;
            if (where.package.status && pkg.status !== where.package.status) return false;
            if (
              where.package.programId?.in &&
              !where.package.programId.in.includes(pkg.programId)
            ) {
              return false;
            }
          }
          return true;
        });

        filtered.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

        return Promise.resolve(
          filtered.map((att) => {
            const pkg = quizPackages.find((p) => p.id === att.packageId)!;
            return {
              ...att,
              package: {
                id: pkg.id,
                title: pkg.title,
                durationMinutes: pkg.durationMinutes,
                program: programsById.get(pkg.programId)!,
                questions: pkg.questionIds.map((questionId) => ({ questionId })),
              },
              answers: att.answeredQuestionIds.map((questionId) => ({ questionId })),
            };
          }),
        );
      }),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              NODE_ENV: 'test',
              JWT_ACCESS_SECRET: ACCESS_SECRET,
              JWT_REFRESH_SECRET: 'live-class-refresh-secret-32-chars',
              JWT_ACCESS_EXPIRES_IN: '15m',
              JWT_REFRESH_EXPIRES_IN: '7d',
              ADMIN_WHATSAPP_NUMBER: '6281234567890',
            }),
          ],
        }),
        PrismaModule,
        StorageModule,
        AuthModule,
        QuizModule,
        LiveClassModule,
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
    const sign = (u: (typeof usersById)[string]) =>
      jwt.sign(
        { sub: u.id, role: u.role, tokenVersion: u.tokenVersion, type: 'access' },
        { secret: ACCESS_SECRET },
      );

    adminToken = sign(usersById['admin-1']);
    tentor1Token = sign(usersById['tentor-1']);
    tentor2Token = sign(usersById['tentor-2']);
    studentToken = sign(usersById['student-1']);

    const studentQuizService = moduleRef.get(StudentQuizService);
    autoSubmitSpy = jest
      .spyOn(studentQuizService, 'autoSubmitExpiredAttemptsForUser')
      .mockImplementation(async (userId: string, nowUtc: Date = new Date()) => {
        const finalized: Array<{ attemptId: string; packageId: string }> = [];
        for (const att of attempts) {
          if (
            att.userId === userId &&
            att.status === AttemptStatus.IN_PROGRESS &&
            att.expiresAt &&
            att.expiresAt.getTime() < nowUtc.getTime()
          ) {
            att.status = AttemptStatus.SUBMITTED;
            att.submittedAt = nowUtc;
            att.witaDate = toWitaDateObject(nowUtc);
            finalized.push({ attemptId: att.id, packageId: att.packageId });
          }
        }
        return finalized;
      });
  });

  beforeEach(() => {
    jest.useRealTimers();
    autoSubmitSpy.mockClear();

    const now = new Date();
    liveClasses = [];
    attempts = [];
    quizPackages = [
      {
        id: 'pkg-1',
        programId: PROG_EN.id,
        title: 'English Grammar #1',
        durationMinutes: 15,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date(now.getTime() - 5000),
        questionIds: ['q1', 'q2', 'q3'],
      },
      {
        id: 'pkg-2',
        programId: PROG_EN.id,
        title: 'English Reading #2',
        durationMinutes: null,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date(now.getTime() - 4000),
        questionIds: ['q4', 'q5'],
      },
      {
        id: 'pkg-3',
        programId: PROG_EN.id,
        title: 'English Listening #3',
        durationMinutes: 10,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date(now.getTime() - 3000),
        questionIds: ['q6'],
      },
      {
        id: 'pkg-4',
        programId: PROG_EN.id,
        title: 'English Vocab #4',
        durationMinutes: 20,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date(now.getTime() - 2000),
        questionIds: ['q7'],
      },
      {
        id: 'pkg-5',
        programId: PROG_EN.id,
        title: 'English Speaking #5',
        durationMinutes: 15,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: new Date(now.getTime() - 1000),
        questionIds: ['q8'],
      },
      {
        id: 'pkg-sd',
        programId: PROG_SD.id,
        title: 'Matematika SD #1',
        durationMinutes: 10,
        status: ContentStatus.PUBLISHED,
        deletedAt: null,
        createdAt: now,
        questionIds: ['q9'],
      },
    ];
  });

  afterAll(async () => {
    jest.useRealTimers();
    if (app) {
      await app.close();
    }
  });

  describe('Backoffice CRUD /api/v1/backoffice/live-classes (AC-026 & BR-003)', () => {
    it('menolak pembuatan jadwal jika endTime <= startTime WITA atau URL bukan Zoom', async () => {
      // Waktu selesai <= mulai
      const resTime = await request(app.getHttpServer())
        .post('/api/v1/backoffice/live-classes')
        .set('Authorization', `Bearer ${tentor1Token}`)
        .send({
          programId: PROG_EN.id,
          title: 'Kelas Grammar Intensif',
          instructorName: 'Kak Rina',
          dateWita: '2026-12-26',
          startTimeWita: '19:00',
          endTimeWita: '18:30',
          zoomUrl: 'https://us02web.zoom.us/j/12345678901',
        })
        .expect(400);

      expect(resTime.body.errorCode).toBe('INVALID_LIVE_CLASS_TIME_RANGE');
      expect(resTime.body.fieldErrors.endTimeWita).toBeDefined();

      // URL non-Zoom
      const resZoom = await request(app.getHttpServer())
        .post('/api/v1/backoffice/live-classes')
        .set('Authorization', `Bearer ${tentor1Token}`)
        .send({
          programId: PROG_EN.id,
          title: 'Kelas Grammar Intensif',
          instructorName: 'Kak Rina',
          dateWita: '2026-12-26',
          startTimeWita: '19:00',
          endTimeWita: '20:00',
          zoomUrl: 'https://meet.google.com/abc-defg-hij',
        })
        .expect(400);

      expect(resZoom.body.errorCode).toBe('INVALID_ZOOM_URL');
      expect(resZoom.body.fieldErrors.zoomUrl).toBeDefined();
    });

    it('membuat jadwal WITA valid, menegakkan isolasi kepemilikan Tentor, dan mengizinkan Admin mengelola semua', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/api/v1/backoffice/live-classes')
        .set('Authorization', `Bearer ${tentor1Token}`)
        .send({
          programId: PROG_EN.id,
          title: 'Live Grammar Tenses',
          instructorName: 'Kak Rina',
          dateWita: '2026-12-27',
          startTimeWita: '19:00',
          endTimeWita: '20:30',
          zoomUrl: 'https://us02web.zoom.us/j/88811122233',
          meetingId: '888 1112 2233',
          passcode: 'EDU2026',
        })
        .expect(201);

      const createdId = createRes.body.liveClass.id;
      expect(createRes.body.liveClass.startTimeWita).toBe('19:00');
      expect(createRes.body.liveClass.endTimeWita).toBe('20:30');
      expect(createRes.body.liveClass.timeRangeWita).toBe('19:00–20:30 WITA');
      expect(createRes.body.liveClass.meetingId).toBe('888 1112 2233');
      expect(createRes.body.liveClass.passcode).toBe('EDU2026');

      // Tentor 2 tidak boleh mengubah atau menghapus jadwal milik Tentor 1
      await request(app.getHttpServer())
        .patch(`/api/v1/backoffice/live-classes/${createdId}`)
        .set('Authorization', `Bearer ${tentor2Token}`)
        .send({ title: 'Diubah Paksa' })
        .expect(403);

      await request(app.getHttpServer())
        .delete(`/api/v1/backoffice/live-classes/${createdId}`)
        .set('Authorization', `Bearer ${tentor2Token}`)
        .expect(403);

      // Tentor 1 (pemilik) dapat mengubah jadwal miliknya
      const patchRes = await request(app.getHttpServer())
        .patch(`/api/v1/backoffice/live-classes/${createdId}`)
        .set('Authorization', `Bearer ${tentor1Token}`)
        .send({ title: 'Live Grammar Tenses Updated' })
        .expect(200);
      expect(patchRes.body.liveClass.title).toBe('Live Grammar Tenses Updated');

      // Admin berhak menghapus jadwal milik siapa pun (BR-003)
      await request(app.getHttpServer())
        .delete(`/api/v1/backoffice/live-classes/${createdId}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
    });
  });

  describe('Student Live Classes /api/v1/student/live-classes (AC-018, AC-019)', () => {
    it('memfilter hanya Program aktif Murid dan menghitung status H-16, H-15, LIVE, dan ARCHIVED dari waktu server', async () => {
      const startAt = parseWitaDateTimeToUtc('2026-12-26', '19:00');
      const endAt = parseWitaDateTimeToUtc('2026-12-26', '20:00');

      liveClasses.push(
        {
          id: 'lc-en-1',
          programId: PROG_EN.id,
          title: 'English Speaking Club',
          instructorName: 'Kak Rina',
          startAt,
          endAt,
          zoomUrl: 'https://us02web.zoom.us/j/11122233344',
          meetingId: '111 2223 3344',
          passcode: 'SPEAK1',
          createdById: 'admin-1',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 'lc-sd-1',
          programId: PROG_SD.id,
          title: 'Matematika SD Pecahan',
          instructorName: 'Kak Budi',
          startAt,
          endAt,
          zoomUrl: 'https://us02web.zoom.us/j/99988877766',
          meetingId: '999 8887 7766',
          passcode: 'SD123',
          createdById: 'admin-1',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      );

      // 1. Pukul 18:44 WITA (H-16 mnt) -> UPCOMING, canJoin false, zoomUrl null, Meeting ID & Passcode tetap tampil
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      jest.setSystemTime(parseWitaDateTimeToUtc('2026-12-26', '18:44'));

      const res1844 = await request(app.getHttpServer())
        .get('/api/v1/student/live-classes')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res1844.body.upcoming).toHaveLength(1);
      expect(res1844.body.archived).toHaveLength(0);
      expect(res1844.body.upcoming[0].id).toBe('lc-en-1');
      expect(res1844.body.upcoming[0].status).toBe('UPCOMING');
      expect(res1844.body.upcoming[0].canJoin).toBe(false);
      expect(res1844.body.upcoming[0].zoomUrl).toBeNull();
      expect(res1844.body.upcoming[0].meetingId).toBe('111 2223 3344');
      expect(res1844.body.upcoming[0].passcode).toBe('SPEAK1');
      expect(res1844.body.upcoming[0].disabledReason).toBe('Dibuka 15 menit sebelum mulai');

      // 2. Pukul 18:45 WITA (H-15 mnt) -> JOINABLE, canJoin true, zoomUrl tersedia
      jest.setSystemTime(parseWitaDateTimeToUtc('2026-12-26', '18:45'));
      const res1845 = await request(app.getHttpServer())
        .get('/api/v1/student/live-classes')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res1845.body.upcoming[0].status).toBe('JOINABLE');
      expect(res1845.body.upcoming[0].canJoin).toBe(true);
      expect(res1845.body.upcoming[0].zoomUrl).toBe('https://us02web.zoom.us/j/11122233344');

      // 3. Pukul 19:15 WITA -> LIVE, canJoin true
      jest.setSystemTime(parseWitaDateTimeToUtc('2026-12-26', '19:15'));
      const res1915 = await request(app.getHttpServer())
        .get('/api/v1/student/live-classes')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res1915.body.upcoming[0].status).toBe('LIVE');
      expect(res1915.body.upcoming[0].canJoin).toBe(true);

      // 4. Pukul 20:01 WITA -> otomatis pindah ke archived
      jest.setSystemTime(parseWitaDateTimeToUtc('2026-12-26', '20:01'));
      const res2001 = await request(app.getHttpServer())
        .get('/api/v1/student/live-classes')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(res2001.body.upcoming).toHaveLength(0);
      expect(res2001.body.archived).toHaveLength(1);
      expect(res2001.body.archived[0].status).toBe('ARCHIVED');
      expect(res2001.body.archived[0].canJoin).toBe(false);
      expect(res2001.body.archived[0].zoomUrl).toBeNull();

      // 5. Filter program yang tidak dimiliki Murid ditolak 403
      await request(app.getHttpServer())
        .get(`/api/v1/student/live-classes?programId=${PROG_SD.id}`)
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(403);
    });
  });

  describe('Student Home Aggregation /api/v1/student/home (MOB-04)', () => {
    it('menjalankan autoSubmitExpiredAttemptsForUser, mengembalikan maks 4 paket + kuota WITA, dan menerapkan 3 prioritas Hero Banner', async () => {
      jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
      const nowWita = parseWitaDateTimeToUtc('2026-12-26', '18:50');
      jest.setSystemTime(nowWita);

      // Jadwal Bahasa Inggris sedang JOINABLE (19:00–20:00 WITA, sekarang 18:50 WITA)
      liveClasses.push({
        id: 'lc-home-1',
        programId: PROG_EN.id,
        title: 'Live Grammar Review',
        instructorName: 'Kak Rina',
        startAt: parseWitaDateTimeToUtc('2026-12-26', '19:00'),
        endAt: parseWitaDateTimeToUtc('2026-12-26', '20:00'),
        zoomUrl: 'https://us02web.zoom.us/j/55566677788',
        meetingId: '555 6667 7788',
        passcode: 'REV99',
        createdById: 'admin-1',
        createdAt: nowWita,
        updatedAt: nowWita,
      });

      // Ada 1 sesi kuis IN_PROGRESS yang SUDAH kedaluwarsa -> harus otomatis disubmit oleh autoSubmitExpiredAttemptsForUser
      attempts.push({
        id: 'att-expired',
        userId: 'student-1',
        packageId: 'pkg-5',
        status: AttemptStatus.IN_PROGRESS,
        startedAt: new Date(nowWita.getTime() - 20 * 60_000),
        updatedAt: new Date(nowWita.getTime() - 18 * 60_000),
        expiresAt: new Date(nowWita.getTime() - 5 * 60_000),
        submittedAt: null,
        witaDate: null,
        answeredQuestionIds: ['q8'],
      });

      // Panggil /student/home -> sesi expired di-auto-submit sehingga Hero jatuh ke Prioritas 2 (LIVE_CLASS)
      const resPriority2 = await request(app.getHttpServer())
        .get('/api/v1/student/home')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(autoSubmitSpy).toHaveBeenCalledWith('student-1', expect.any(Date));
      expect(resPriority2.body.autoSubmittedCount).toBe(1);
      expect(resPriority2.body.activePrograms).toHaveLength(1);
      expect(resPriority2.body.activePrograms[0].name).toBe('Bahasa Inggris');
      expect(resPriority2.body.heroPriority).toBe('LIVE_CLASS');
      expect(resPriority2.body.inProgressAttempt).toBeNull();
      expect(resPriority2.body.activeLiveClass.id).toBe('lc-home-1');
      expect(resPriority2.body.nearestLiveClass.id).toBe('lc-home-1');
      // Maksimal 4 paket terbaru (pkg-5, pkg-4, pkg-3, pkg-2; pkg-sd tidak ikut)
      expect(resPriority2.body.latestQuizPackages).toHaveLength(4);
      expect(resPriority2.body.latestQuizPackages[0].id).toBe('pkg-5');
      // pkg-5 baru saja auto-submit 1x hari ini -> sisa kuota 2/3
      expect(resPriority2.body.latestQuizPackages[0].usedQuotaToday).toBe(1);
      expect(resPriority2.body.latestQuizPackages[0].remainingQuotaToday).toBe(2);

      // Tambahkan sesi kuis IN_PROGRESS aktif -> Hero wajib naik ke Prioritas 1 (RESUME_QUIZ)
      attempts.push({
        id: 'att-active',
        userId: 'student-1',
        packageId: 'pkg-1',
        status: AttemptStatus.IN_PROGRESS,
        startedAt: new Date(nowWita.getTime() - 2 * 60_000),
        updatedAt: nowWita,
        expiresAt: new Date(nowWita.getTime() + 13 * 60_000),
        submittedAt: null,
        witaDate: null,
        answeredQuestionIds: ['q1', 'q2'],
      });

      const resPriority1 = await request(app.getHttpServer())
        .get('/api/v1/student/home')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(resPriority1.body.heroPriority).toBe('RESUME_QUIZ');
      expect(resPriority1.body.inProgressAttempt.attemptId).toBe('att-active');
      expect(resPriority1.body.inProgressAttempt.answeredCount).toBe(2);
      expect(resPriority1.body.inProgressAttempt.questionCount).toBe(3);

      // Hapus sesi aktif dan geser waktu ke 18:00 WITA (belum H-15 mnt) -> Hero menjadi Prioritas 3 (DEFAULT), namun nearestLiveClass tetap terisi
      attempts = attempts.filter((a) => a.id !== 'att-active');
      jest.setSystemTime(parseWitaDateTimeToUtc('2026-12-26', '18:00'));

      const resPriority3 = await request(app.getHttpServer())
        .get('/api/v1/student/home')
        .set('Authorization', `Bearer ${studentToken}`)
        .expect(200);

      expect(resPriority3.body.heroPriority).toBe('DEFAULT');
      expect(resPriority3.body.activeLiveClass).toBeNull();
      expect(resPriority3.body.nearestLiveClass.id).toBe('lc-home-1');
      expect(resPriority3.body.nearestLiveClass.canJoin).toBe(false);
    });
  });
});
