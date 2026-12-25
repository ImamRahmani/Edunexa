import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { UserRole, UserStatus } from '@prisma/client';
import request from 'supertest';
import { AuthModule } from '../auth/auth.module';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { JsonLoggerService } from '../common/logger/json-logger.service';
import { createGlobalValidationPipe } from '../common/pipes/validation.pipe';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { UsersModule } from './users.module';

const ACCESS_SECRET = 'users-integration-access-secret-32-chars';
const PROG_SMA = {
  id: '11111111-1111-4111-8111-111111111111',
  slug: 'sma',
  name: 'SMA',
  displayOrder: 3,
};
const PROG_IELTS = {
  id: '22222222-2222-4222-8222-222222222222',
  slug: 'ielts',
  name: 'IELTS',
  displayOrder: 5,
};

describe('Users & Dashboard HTTP Integration (RBAC + AC-027/028/029)', () => {
  let app: INestApplication;
  let adminToken: string;
  let tentorToken: string;
  let studentToken: string;
  let pendingStudentStatus: UserStatus;
  let pendingStudentReason: string | null;
  let assignedProgramIds: string[];

  beforeAll(async () => {
    pendingStudentStatus = UserStatus.PENDING;
    pendingStudentReason = null;
    assignedProgramIds = [];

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
        'tentor-1',
        {
          id: 'tentor-1',
          fullName: 'Tentor Edunexa',
          email: 'tentor@edunexa.id',
          phone: null,
          role: UserRole.TENTOR,
          status: UserStatus.ACTIVE,
          tokenVersion: 1,
        },
      ],
      [
        'student-active',
        {
          id: 'student-active',
          fullName: 'Murid Aktif',
          email: 'murid@edunexa.id',
          phone: '081234567890',
          role: UserRole.STUDENT,
          status: UserStatus.ACTIVE,
          tokenVersion: 1,
        },
      ],
    ]);

    const formatPendingStudent = () => ({
      id: 'student-pending',
      fullName: 'Calon Murid',
      email: 'calon@edunexa.id',
      phone: '081299998888',
      role: UserRole.STUDENT,
      status: pendingStudentStatus,
      requestedProgram: PROG_SMA,
      studentPrograms: assignedProgramIds.map((pid) => ({
        program: pid === PROG_SMA.id ? PROG_SMA : PROG_IELTS,
      })),
      rejectionReason: pendingStudentReason,
      tokenVersion: 1,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const prismaMock = {
      user: {
        findUnique: jest.fn(async ({ where }: { where: { id?: string; email?: string } }) => {
          if (where.id === 'student-pending') {
            return formatPendingStudent();
          }
          if (where.id && usersMap.has(where.id)) {
            return usersMap.get(where.id);
          }
          return null;
        }),
        findMany: jest.fn(async () => [formatPendingStudent()]),
        groupBy: jest.fn(async () => [{ status: pendingStudentStatus, _count: { _all: 1 } }]),
        count: jest.fn(async () => 1),
        update: jest.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          if (where.id === 'student-pending') {
            if (data.status) pendingStudentStatus = data.status as UserStatus;
            if (data.rejectionReason !== undefined) {
              pendingStudentReason = data.rejectionReason as string | null;
            }
            return formatPendingStudent();
          }
          const user = usersMap.get(where.id);
          return { ...user, ...data, createdAt: new Date(), updatedAt: new Date() };
        }),
      },
      program: {
        count: jest.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
          where.id.in.filter((id) => id === PROG_SMA.id || id === PROG_IELTS.id).length,
        ),
      },
      studentProgram: {
        deleteMany: jest.fn(async () => {
          assignedProgramIds = [];
          return { count: 0 };
        }),
        createMany: jest.fn(async ({ data }: { data: { programId: string }[] }) => {
          assignedProgramIds = data.map((d) => d.programId);
          return { count: data.length };
        }),
        count: jest.fn(async () => assignedProgramIds.length),
      },
      video: { count: jest.fn(async () => 2) },
      pdfModule: { count: jest.fn(async () => 3) },
      question: { count: jest.fn(async () => 10) },
      liveClass: { count: jest.fn(async () => 1) },
      $transaction: jest.fn(),
    };
    prismaMock.$transaction.mockImplementation(async (fn) => fn(prismaMock));

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [
            () => ({
              NODE_ENV: 'test',
              JWT_ACCESS_SECRET: ACCESS_SECRET,
              JWT_REFRESH_SECRET: 'users-integration-refresh-secret-32-chars',
              ADMIN_WHATSAPP_NUMBER: '6281234567890',
            }),
          ],
        }),
        PrismaModule,
        AuthModule,
        UsersModule,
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
    tentorToken = await jwt.signAsync(
      { sub: 'tentor-1', role: UserRole.TENTOR, tokenVersion: 1, type: 'access' },
      { secret: ACCESS_SECRET, expiresIn: '15m' },
    );
    studentToken = await jwt.signAsync(
      { sub: 'student-active', role: UserRole.STUDENT, tokenVersion: 1, type: 'access' },
      { secret: ACCESS_SECRET, expiresIn: '15m' },
    );
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    pendingStudentStatus = UserStatus.PENDING;
    pendingStudentReason = null;
    assignedProgramIds = [];
  });

  it('Tentor ditolak 403 pada /backoffice/students dan /backoffice/tentors (AC-027, AC-028)', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/backoffice/students')
      .set('Authorization', `Bearer ${tentorToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/backoffice/tentors')
      .set('Authorization', `Bearer ${tentorToken}`)
      .expect(403);
  });

  it('Murid ditolak 403 pada /backoffice/dashboard', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/backoffice/dashboard')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
  });

  it('Admin menolak murid dengan alasan < 5 karakter -> 400 VALIDATION_ERROR (AC-028)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/backoffice/students/student-pending/reject')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'abcd' })
      .expect(400);

    expect(res.body.errorCode).toBe('VALIDATION_ERROR');
    expect(res.body.fieldErrors.reason).toBeDefined();
  });

  it('Admin menolak murid dengan alasan valid >= 5 karakter -> 200 REJECTED (AC-028)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/backoffice/students/student-pending/reject')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Belum terdaftar sebagai peserta kelas aktif' })
      .expect(200);

    expect(res.body.student.status).toBe(UserStatus.REJECTED);
    expect(res.body.student.rejectionReason).toBe('Belum terdaftar sebagai peserta kelas aktif');
  });

  it('Admin menyetujui murid dengan 2 Program aktif -> 200 ACTIVE (AC-028)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/backoffice/students/student-pending/approve')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ programIds: [PROG_SMA.id, PROG_IELTS.id] })
      .expect(200);

    expect(res.body.student.status).toBe(UserStatus.ACTIVE);
    expect(res.body.student.activePrograms).toHaveLength(2);
  });

  it('Reset kata sandi menolak < 8 karakter (400) dan menerima >= 8 karakter (200) (AC-029)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/backoffice/tentors/tentor-1/reset-password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newPassword: '1234567' })
      .expect(400);

    const ok = await request(app.getHttpServer())
      .post('/api/v1/backoffice/tentors/tentor-1/reset-password')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ newPassword: 'passwordbaru123' })
      .expect(200);

    expect(ok.body.message).toContain('berhasil direset');
  });

  it('Dashboard mengembalikan metrik terisolasi untuk Admin dan Tentor (NFR-005)', async () => {
    const adminRes = await request(app.getHttpServer())
      .get('/api/v1/backoffice/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(adminRes.body.role).toBe('ADMIN');
    expect(adminRes.body.metrics.pendingStudentsCount).toBeDefined();

    const tentorRes = await request(app.getHttpServer())
      .get('/api/v1/backoffice/dashboard')
      .set('Authorization', `Bearer ${tentorToken}`)
      .expect(200);
    expect(tentorRes.body.role).toBe('TENTOR');
    expect(tentorRes.body.metrics.myMaterialsCount).toBe(5);
    expect(tentorRes.body.metrics.myQuestionsCount).toBe(10);
    expect(tentorRes.body.metrics.pendingStudentsCount).toBeUndefined();
    expect(tentorRes.body.metrics.activeStudentsCount).toBeUndefined();
  });
});
