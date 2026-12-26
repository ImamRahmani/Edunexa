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
import { CatalogModule } from './catalog.module';

const ACCESS_SECRET = 'catalog-integration-access-secret-32-chars';

const PROG_IELTS = {
  id: 'prog-ielts',
  slug: 'ielts',
  name: 'IELTS',
  description: 'Persiapan IELTS',
  displayOrder: 5,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const PROG_SMP = {
  id: 'prog-smp',
  slug: 'smp',
  name: 'SMP',
  description: 'Program SMP',
  displayOrder: 2,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const SUBJ_READING = {
  id: 'subj-reading',
  programId: PROG_IELTS.id,
  name: 'IELTS Reading',
  description: 'Teknik Reading',
  displayOrder: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const SUBJ_SMP_MATH = {
  id: 'subj-smp-math',
  programId: PROG_SMP.id,
  name: 'Matematika SMP',
  description: 'Aljabar SMP',
  displayOrder: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
};

interface MockTopic {
  id: string;
  subjectId: string;
  title: string;
  description: string | null;
  displayOrder: number;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
  linkedQuestionCount: number;
}

interface MockVideo {
  id: string;
  topicId: string;
  title: string;
  youtubeUrl: string;
  youtubeVideoId: string;
  status: ContentStatus;
  displayOrder: number;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MockPdf {
  id: string;
  topicId: string;
  title: string;
  storageKey: string;
  originalFilename: string;
  fileSizeBytes: number;
  status: ContentStatus;
  displayOrder: number;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
}

describe('CatalogModule & Authenticated Media HTTP Integration (TASK-010)', () => {
  let app: INestApplication;
  let tempStorageRoot: string;
  let adminToken: string;
  let tentorAToken: string;
  let tentorBToken: string;
  let studentIeltsToken: string;

  let programs: Array<Omit<typeof PROG_IELTS, 'description'> & { description: string | null }>;
  let subjects: Array<Omit<typeof SUBJ_READING, 'description'> & { description: string | null }>;
  let topics: MockTopic[];
  let videos: MockVideo[];
  let pdfModules: MockPdf[];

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
      'student-ielts',
      {
        id: 'student-ielts',
        fullName: 'Murid IELTS',
        email: 'murid.ielts@edunexa.id',
        phone: '081234567890',
        role: UserRole.STUDENT,
        status: UserStatus.ACTIVE,
        tokenVersion: 1,
      },
    ],
  ]);

  function resetData() {
    programs = [{ ...PROG_IELTS }, { ...PROG_SMP }];
    subjects = [{ ...SUBJ_READING }, { ...SUBJ_SMP_MATH }];
    topics = [
      {
        id: 'topic-linked',
        subjectId: SUBJ_READING.id,
        title: 'Skimming & Scanning',
        description: 'Topik dengan soal terhubung',
        displayOrder: 1,
        createdById: 'tentor-a',
        createdAt: new Date(),
        updatedAt: new Date(),
        linkedQuestionCount: 1,
      },
      {
        id: 'topic-tentor-b',
        subjectId: SUBJ_READING.id,
        title: 'True False Not Given',
        description: 'Dibuat Tentor B',
        displayOrder: 2,
        createdById: 'tentor-b',
        createdAt: new Date(),
        updatedAt: new Date(),
        linkedQuestionCount: 0,
      },
      {
        id: 'topic-smp',
        subjectId: SUBJ_SMP_MATH.id,
        title: 'Persamaan Linear',
        description: null,
        displayOrder: 1,
        createdById: 'admin-1',
        createdAt: new Date(),
        updatedAt: new Date(),
        linkedQuestionCount: 0,
      },
    ];
    videos = [
      {
        id: 'vid-ielts-pub',
        topicId: 'topic-linked',
        title: 'Video IELTS Terbit',
        youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        youtubeVideoId: 'dQw4w9WgXcQ',
        status: ContentStatus.PUBLISHED,
        displayOrder: 1,
        createdById: 'tentor-a',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'vid-ielts-draft',
        topicId: 'topic-linked',
        title: 'Video IELTS Draf',
        youtubeUrl: 'https://youtu.be/abc_DEF-123',
        youtubeVideoId: 'abc_DEF-123',
        status: ContentStatus.DRAFT,
        displayOrder: 2,
        createdById: 'tentor-b',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'vid-smp-pub',
        topicId: 'topic-smp',
        title: 'Video SMP Terbit',
        youtubeUrl: 'https://youtu.be/12345678901',
        youtubeVideoId: '12345678901',
        status: ContentStatus.PUBLISHED,
        displayOrder: 1,
        createdById: 'admin-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    pdfModules = [];
  }

  function hydrateTopic(t: MockTopic) {
    const subj = subjects.find((s) => s.id === t.subjectId)!;
    const prog = programs.find((p) => p.id === subj.programId)!;
    const creator = usersMap.get(t.createdById)!;
    return {
      ...t,
      subject: {
        ...subj,
        program: prog,
      },
      createdBy: { id: creator.id, fullName: creator.fullName, role: creator.role },
      _count: {
        videos: videos.filter((v) => v.topicId === t.id).length,
        pdfModules: pdfModules.filter((p) => p.topicId === t.id).length,
        questions: t.linkedQuestionCount,
      },
    };
  }

  function hydrateVideo(v: MockVideo) {
    const t = topics.find((item) => item.id === v.topicId)!;
    const subj = subjects.find((s) => s.id === t.subjectId)!;
    const prog = programs.find((p) => p.id === subj.programId)!;
    const creator = usersMap.get(v.createdById)!;
    return {
      ...v,
      topic: {
        id: t.id,
        title: t.title,
        subjectId: t.subjectId,
        subject: {
          id: subj.id,
          name: subj.name,
          programId: subj.programId,
          program: { id: prog.id, slug: prog.slug, name: prog.name },
        },
      },
      createdBy: { id: creator.id, fullName: creator.fullName, role: creator.role },
    };
  }

  function hydratePdf(p: MockPdf) {
    const t = topics.find((item) => item.id === p.topicId)!;
    const subj = subjects.find((s) => s.id === t.subjectId)!;
    const prog = programs.find((pr) => pr.id === subj.programId)!;
    const creator = usersMap.get(p.createdById)!;
    return {
      ...p,
      topic: {
        id: t.id,
        title: t.title,
        subjectId: t.subjectId,
        subject: {
          id: subj.id,
          name: subj.name,
          programId: subj.programId,
          program: { id: prog.id, slug: prog.slug, name: prog.name },
        },
      },
      createdBy: { id: creator.id, fullName: creator.fullName, role: creator.role },
    };
  }

  beforeAll(async () => {
    tempStorageRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'edunexa-catalog-test-'));
    resetData();

    const prismaMock = {
      user: {
        findUnique: jest.fn(async ({ where }: { where: { id?: string } }) =>
          where.id ? (usersMap.get(where.id) ?? null) : null,
        ),
      },
      studentProgram: {
        findMany: jest.fn(async ({ where }: { where: { userId: string } }) => {
          if (where.userId === 'student-ielts') {
            return [{ userId: 'student-ielts', programId: PROG_IELTS.id, program: PROG_IELTS }];
          }
          return [];
        }),
        findUnique: jest.fn(
          async ({
            where,
          }: {
            where: { userId_programId: { userId: string; programId: string } };
          }) => {
            if (
              where.userId_programId.userId === 'student-ielts' &&
              where.userId_programId.programId === PROG_IELTS.id
            ) {
              return { userId: 'student-ielts', programId: PROG_IELTS.id };
            }
            return null;
          },
        ),
      },
      program: {
        findMany: jest.fn(async () =>
          programs.map((p) => ({
            ...p,
            _count: {
              subjects: subjects.filter((s) => s.programId === p.id).length,
              studentPrograms: p.id === PROG_IELTS.id ? 1 : 0,
              quizPackages: 0,
              liveClasses: 0,
            },
          })),
        ),
        findUnique: jest.fn(async ({ where }: { where: { id?: string; slug?: string } }) => {
          const found = programs.find((p) =>
            where.id ? p.id === where.id : p.slug === where.slug,
          );
          if (!found) return null;
          return {
            ...found,
            _count: {
              subjects: subjects.filter((s) => s.programId === found.id).length,
              studentPrograms: found.id === PROG_IELTS.id ? 1 : 0,
              quizPackages: 0,
              liveClasses: 0,
            },
          };
        }),
        aggregate: jest.fn(async () => ({ _max: { displayOrder: programs.length } })),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const created = {
            id: `prog-${programs.length + 1}`,
            slug: String(data.slug),
            name: String(data.name),
            description: (data.description as string | null) ?? null,
            displayOrder: Number(data.displayOrder ?? 1),
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          programs.push(created);
          return {
            ...created,
            _count: { subjects: 0, studentPrograms: 0, quizPackages: 0, liveClasses: 0 },
          };
        }),
        delete: jest.fn(async ({ where }: { where: { id: string } }) => {
          programs = programs.filter((p) => p.id !== where.id);
          return {};
        }),
      },
      subject: {
        findMany: jest.fn(async ({ where }: { where?: { programId?: string | { in: string[] } } }) => {
          const filtered = subjects.filter((s) => {
            if (!where?.programId) return true;
            if (typeof where.programId === 'string') return s.programId === where.programId;
            return where.programId.in.includes(s.programId);
          });
          return filtered.map((s) => ({
            ...s,
            program: programs.find((p) => p.id === s.programId)!,
            _count: { topics: topics.filter((t) => t.subjectId === s.id).length },
          }));
        }),
        findUnique: jest.fn(
          async ({
            where,
          }: {
            where: { id?: string; programId_name?: { programId: string; name: string } };
          }) => {
            const found = subjects.find((s) => {
              if (where.id) return s.id === where.id;
              if (where.programId_name) {
                return (
                  s.programId === where.programId_name.programId &&
                  s.name === where.programId_name.name
                );
              }
              return false;
            });
            if (!found) return null;
            return {
              ...found,
              program: programs.find((p) => p.id === found.programId)!,
              _count: { topics: topics.filter((t) => t.subjectId === found.id).length },
            };
          },
        ),
        aggregate: jest.fn(async () => ({ _max: { displayOrder: subjects.length } })),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const created = {
            id: `subj-${subjects.length + 1}`,
            programId: String(data.programId),
            name: String(data.name),
            description: (data.description as string | null) ?? null,
            displayOrder: Number(data.displayOrder ?? 1),
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          subjects.push(created);
          return {
            ...created,
            program: programs.find((p) => p.id === created.programId)!,
            _count: { topics: 0 },
          };
        }),
      },
      topic: {
        findMany: jest.fn(
          async ({
            where,
            include,
          }: {
            where?: { subjectId?: string };
            include?: { _count?: { select?: { videos?: unknown } } };
          }) => {
            const filtered = topics.filter((t) =>
              where?.subjectId ? t.subjectId === where.subjectId : true,
            );
            return filtered.map((t) => {
              const base = hydrateTopic(t);
              if (
                include?._count?.select?.videos &&
                typeof include._count.select.videos === 'object'
              ) {
                return {
                  ...base,
                  _count: {
                    videos: videos.filter(
                      (v) => v.topicId === t.id && v.status === ContentStatus.PUBLISHED,
                    ).length,
                    pdfModules: pdfModules.filter(
                      (p) => p.topicId === t.id && p.status === ContentStatus.PUBLISHED,
                    ).length,
                  },
                };
              }
              return base;
            });
          },
        ),
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
          const found = topics.find((t) => t.id === where.id);
          return found ? hydrateTopic(found) : null;
        }),
        aggregate: jest.fn(async () => ({ _max: { displayOrder: topics.length } })),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const created: MockTopic = {
            id: `topic-${topics.length + 1}`,
            subjectId: String(data.subjectId),
            title: String(data.title),
            description: (data.description as string | null) ?? null,
            displayOrder: Number(data.displayOrder ?? 1),
            createdById: String(data.createdById),
            createdAt: new Date(),
            updatedAt: new Date(),
            linkedQuestionCount: 0,
          };
          topics.push(created);
          return hydrateTopic(created);
        }),
        delete: jest.fn(async ({ where }: { where: { id: string } }) => {
          topics = topics.filter((t) => t.id !== where.id);
          return {};
        }),
      },
      video: {
        findMany: jest.fn(
          async ({ where }: { where?: { topicId?: string; status?: ContentStatus } }) =>
            videos
              .filter((v) => {
                if (where?.topicId && v.topicId !== where.topicId) return false;
                if (where?.status && v.status !== where.status) return false;
                return true;
              })
              .map(hydrateVideo),
        ),
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
          const found = videos.find((v) => v.id === where.id);
          return found ? hydrateVideo(found) : null;
        }),
        aggregate: jest.fn(async () => ({ _max: { displayOrder: videos.length } })),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const created: MockVideo = {
            id: `vid-${videos.length + 1}`,
            topicId: String(data.topicId),
            title: String(data.title),
            youtubeUrl: String(data.youtubeUrl),
            youtubeVideoId: String(data.youtubeVideoId),
            status: (data.status as ContentStatus) ?? ContentStatus.DRAFT,
            displayOrder: Number(data.displayOrder ?? 1),
            createdById: String(data.createdById),
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          videos.push(created);
          return hydrateVideo(created);
        }),
        delete: jest.fn(async ({ where }: { where: { id: string } }) => {
          videos = videos.filter((v) => v.id !== where.id);
          return {};
        }),
      },
      pdfModule: {
        findMany: jest.fn(
          async ({ where }: { where?: { topicId?: string; status?: ContentStatus } }) =>
            pdfModules
              .filter((p) => {
                if (where?.topicId && p.topicId !== where.topicId) return false;
                if (where?.status && p.status !== where.status) return false;
                return true;
              })
              .map(hydratePdf),
        ),
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) => {
          const found = pdfModules.find((p) => p.id === where.id);
          return found ? hydratePdf(found) : null;
        }),
        aggregate: jest.fn(async () => ({ _max: { displayOrder: pdfModules.length } })),
        create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          const created: MockPdf = {
            id: `pdf-${pdfModules.length + 1}`,
            topicId: String(data.topicId),
            title: String(data.title),
            storageKey: String(data.storageKey),
            originalFilename: String(data.originalFilename),
            fileSizeBytes: Number(data.fileSizeBytes),
            status: (data.status as ContentStatus) ?? ContentStatus.DRAFT,
            displayOrder: Number(data.displayOrder ?? 1),
            createdById: String(data.createdById),
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          pdfModules.push(created);
          return hydratePdf(created);
        }),
        update: jest.fn(
          async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
            const idx = pdfModules.findIndex((p) => p.id === where.id);
            pdfModules[idx] = { ...pdfModules[idx], ...data, updatedAt: new Date() } as MockPdf;
            return hydratePdf(pdfModules[idx]);
          },
        ),
        delete: jest.fn(async ({ where }: { where: { id: string } }) => {
          pdfModules = pdfModules.filter((p) => p.id !== where.id);
          return {};
        }),
      },
      question: {
        findFirst: jest.fn(async () => null),
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              NODE_ENV: 'test',
              JWT_ACCESS_SECRET: ACCESS_SECRET,
              JWT_REFRESH_SECRET: 'catalog-integration-refresh-secret-32-chars',
              ADMIN_WHATSAPP_NUMBER: '6281234567890',
              STORAGE_ROOT: tempStorageRoot,
            }),
          ],
        }),
        PrismaModule,
        StorageModule,
        AuthModule,
        CatalogModule,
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
    adminToken = await jwt.signAsync(
      { sub: 'admin-1', role: UserRole.ADMIN, tokenVersion: 1, type: 'access' },
      { secret: ACCESS_SECRET, expiresIn: '15m' },
    );
    tentorAToken = await jwt.signAsync(
      { sub: 'tentor-a', role: UserRole.TENTOR, tokenVersion: 1, type: 'access' },
      { secret: ACCESS_SECRET, expiresIn: '15m' },
    );
    tentorBToken = await jwt.signAsync(
      { sub: 'tentor-b', role: UserRole.TENTOR, tokenVersion: 1, type: 'access' },
      { secret: ACCESS_SECRET, expiresIn: '15m' },
    );
    studentIeltsToken = await jwt.signAsync(
      { sub: 'student-ielts', role: UserRole.STUDENT, tokenVersion: 1, type: 'access' },
      { secret: ACCESS_SECRET, expiresIn: '15m' },
    );
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    await fsp.rm(tempStorageRoot, { recursive: true, force: true });
  });

  beforeEach(() => {
    resetData();
  });

  it('AC-021: Admin dapat membuat Program & Mapel, sedangkan Tentor ditolak 403 (namun bisa GET untuk filter)', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/backoffice/programs')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/backoffice/programs')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .send({ name: 'UTBK' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/backoffice/subjects')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .send({ programId: PROG_IELTS.id, name: 'IELTS Writing' })
      .expect(403);

    const progRes = await request(app.getHttpServer())
      .post('/api/v1/backoffice/programs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'TOEFL' })
      .expect(201);
    expect(progRes.body.program.slug).toBe('toefl');

    const subjRes = await request(app.getHttpServer())
      .post('/api/v1/backoffice/subjects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ programId: progRes.body.program.id, name: 'TOEFL Structure' })
      .expect(201);
    expect(subjRes.body.subject.name).toBe('TOEFL Structure');
  });

  it('AC-022 & BR-005: Hapus Topik berelasi ditolak 409 untuk Admin & Tentor; Tentor tidak bisa ubah/hapus Topik milik orang lain (403)', async () => {
    // Admin mencoba menghapus topic-linked yang masih terikat Video & Soal -> 409
    const blocked = await request(app.getHttpServer())
      .delete('/api/v1/backoffice/topics/topic-linked')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);
    expect(blocked.body.errorCode).toBe('TOPIC_HAS_RELATIONS');

    // Tentor A mencoba mengubah/menghapus topic-tentor-b milik Tentor B -> 403
    await request(app.getHttpServer())
      .patch('/api/v1/backoffice/topics/topic-tentor-b')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .send({ title: 'Diubah Paksa' })
      .expect(403);

    await request(app.getHttpServer())
      .delete('/api/v1/backoffice/topics/topic-tentor-b')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .expect(403);

    // Tentor B dapat menghapus topiknya sendiri yang tidak memiliki relasi -> 200
    await request(app.getHttpServer())
      .delete('/api/v1/backoffice/topics/topic-tentor-b')
      .set('Authorization', `Bearer ${tentorBToken}`)
      .expect(200);
  });

  it('AC-023: Validasi URL YouTube, PDF magic bytes (.docx -> .pdf ditolak), ukuran > 10 MB ditolak, dan isolasi kepemilikan materi', async () => {
    // URL non-YouTube -> 400 + fieldErrors.youtubeUrl
    const badVid = await request(app.getHttpServer())
      .post('/api/v1/backoffice/videos')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .send({
        topicId: 'topic-linked',
        title: 'Video Tidak Valid',
        youtubeUrl: 'https://vimeo.com/123456',
      })
      .expect(400);
    expect(badVid.body.errorCode).toBe('INVALID_YOUTUBE_URL');
    expect(badVid.body.fieldErrors.youtubeUrl).toBeDefined();

    // URL YouTube valid -> 201 + 11-char ID
    const goodVid = await request(app.getHttpServer())
      .post('/api/v1/backoffice/videos')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .send({
        topicId: 'topic-linked',
        title: 'Video Valid',
        youtubeUrl: 'https://youtu.be/dQw4w9WgXcQ',
      })
      .expect(201);
    expect(goodVid.body.video.youtubeVideoId).toBe('dQw4w9WgXcQ');
    expect(goodVid.body.video.status).toBe(ContentStatus.DRAFT);

    // Tentor B tidak boleh menghapus video milik Tentor A -> 403
    await request(app.getHttpServer())
      .delete(`/api/v1/backoffice/videos/${goodVid.body.video.id}`)
      .set('Authorization', `Bearer ${tentorBToken}`)
      .expect(403);

    // File .docx di-rename .pdf (magic bytes PK.. bukan %PDF-) -> 400 INVALID_FILE_SIGNATURE
    const fakeDocxAsPdf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
    const fakeRes = await request(app.getHttpServer())
      .post('/api/v1/backoffice/pdfs')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .field('topicId', 'topic-linked')
      .field('title', 'Modul Palsu')
      .attach('file', fakeDocxAsPdf, { filename: 'palsu.pdf', contentType: 'application/pdf' })
      .expect(400);
    expect(fakeRes.body.errorCode).toBe('INVALID_FILE_SIGNATURE');
    expect(fakeRes.body.fieldErrors.file).toBeDefined();

    // File PDF > 10 MB (11 MB) -> 400 FILE_TOO_LARGE
    const oversizePdf = Buffer.alloc(11 * 1024 * 1024, 0x20);
    Buffer.from('%PDF-1.7\n').copy(oversizePdf, 0);
    const bigRes = await request(app.getHttpServer())
      .post('/api/v1/backoffice/pdfs')
      .set('Authorization', `Bearer ${tentorAToken}`)
      .field('topicId', 'topic-linked')
      .field('title', 'Modul Besar')
      .attach('file', oversizePdf, { filename: 'besar.pdf', contentType: 'application/pdf' })
      .expect(400);
    expect(bigRes.body.errorCode).toBe('FILE_TOO_LARGE');
    expect(bigRes.body.fieldErrors.file).toBeDefined();
  });

  it('AC-005, AC-007 & ADR-006: Isolasi Program & PUBLISHED untuk Murid + Streaming Media Terautentikasi', async () => {
    const validPdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');

    // Unggah 1 PDF PUBLISHED IELTS, 1 PDF DRAFT IELTS, dan 1 PDF PUBLISHED SMP
    const pubIeltsRes = await request(app.getHttpServer())
      .post('/api/v1/backoffice/pdfs')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('topicId', 'topic-linked')
      .field('title', 'Ringkasan IELTS Reading')
      .field('status', 'PUBLISHED')
      .attach('file', validPdfBytes, { filename: 'ielts-reading.pdf' })
      .expect(201);
    const pubIeltsPdfId = pubIeltsRes.body.pdfModule.id as string;

    const draftIeltsRes = await request(app.getHttpServer())
      .post('/api/v1/backoffice/pdfs')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('topicId', 'topic-linked')
      .field('title', 'Draf IELTS')
      .field('status', 'DRAFT')
      .attach('file', validPdfBytes, { filename: 'ielts-draft.pdf' })
      .expect(201);
    const draftIeltsPdfId = draftIeltsRes.body.pdfModule.id as string;

    const pubSmpRes = await request(app.getHttpServer())
      .post('/api/v1/backoffice/pdfs')
      .set('Authorization', `Bearer ${adminToken}`)
      .field('topicId', 'topic-smp')
      .field('title', 'Ringkasan SMP')
      .field('status', 'PUBLISHED')
      .attach('file', validPdfBytes, { filename: 'smp-math.pdf' })
      .expect(201);
    const pubSmpPdfId = pubSmpRes.body.pdfModule.id as string;

    // Student IELTS hanya melihat subject IELTS
    const subjectsRes = await request(app.getHttpServer())
      .get('/api/v1/student/catalog/subjects')
      .set('Authorization', `Bearer ${studentIeltsToken}`)
      .expect(200);
    expect(subjectsRes.body.subjects).toHaveLength(1);
    expect(subjectsRes.body.subjects[0].programId).toBe(PROG_IELTS.id);

    // Student IELTS mencoba filter program SMP -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/student/catalog/subjects?programId=${PROG_SMP.id}`)
      .set('Authorization', `Bearer ${studentIeltsToken}`)
      .expect(403);

    // Student IELTS melihat materi topik: hanya 1 Video PUBLISHED & 1 PDF PUBLISHED (DRAFT tersembunyi)
    const matRes = await request(app.getHttpServer())
      .get('/api/v1/student/catalog/topics/topic-linked/materials')
      .set('Authorization', `Bearer ${studentIeltsToken}`)
      .expect(200);
    expect(matRes.body.videos).toHaveLength(1);
    expect(matRes.body.videos[0].id).toBe('vid-ielts-pub');
    expect(matRes.body.pdfModules).toHaveLength(1);
    expect(matRes.body.pdfModules[0].id).toBe(pubIeltsPdfId);

    // Media streaming tanpa token -> 401
    await request(app.getHttpServer())
      .get(`/api/v1/media/pdfs/${pubIeltsPdfId}/stream`)
      .expect(401);

    // Student IELTS akses PDF DRAFT -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/media/pdfs/${draftIeltsPdfId}/stream`)
      .set('Authorization', `Bearer ${studentIeltsToken}`)
      .expect(403);

    // Student IELTS akses PDF PUBLISHED milik program SMP -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/media/pdfs/${pubSmpPdfId}/stream`)
      .set('Authorization', `Bearer ${studentIeltsToken}`)
      .expect(403);

    // Student IELTS akses PDF PUBLISHED milik program IELTS -> 200 inline & attachment
    const inlineStream = await request(app.getHttpServer())
      .get(`/api/v1/media/pdfs/${pubIeltsPdfId}/stream`)
      .set('Authorization', `Bearer ${studentIeltsToken}`)
      .expect(200);
    expect(inlineStream.headers['content-type']).toContain('application/pdf');
    expect(inlineStream.headers['content-disposition']).toContain('inline;');
    expect(Buffer.isBuffer(inlineStream.body)).toBe(true);
    expect(inlineStream.body.subarray(0, 5).toString('utf8')).toBe('%PDF-');

    const dlStream = await request(app.getHttpServer())
      .get(`/api/v1/media/pdfs/${pubIeltsPdfId}/stream?download=true`)
      .set('Authorization', `Bearer ${studentIeltsToken}`)
      .expect(200);
    expect(dlStream.headers['content-disposition']).toContain('attachment;');

    // Admin boleh mempratinjau PDF berstatus DRAFT -> 200
    await request(app.getHttpServer())
      .get(`/api/v1/media/pdfs/${draftIeltsPdfId}/stream`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Path traversal pada /media/images/:key ditolak 400
    await request(app.getHttpServer())
      .get('/api/v1/media/images/..%2Fsecret.png')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
  });
});
