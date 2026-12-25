import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { JsonLoggerService } from '../common/logger/json-logger.service';
import { createGlobalValidationPipe } from '../common/pipes/validation.pipe';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaService } from '../prisma/prisma.service';
import { AuthModule } from './auth.module';
import { LoginAttemptTrackerService } from './rate-limit/login-attempt-tracker.service';
import { NatSafeThrottlerGuard } from './rate-limit/nat-safe-throttler.guard';

const PROGRAM_SMA = {
  id: '22222222-2222-4222-8222-222222222222',
  slug: 'sma',
  name: 'SMA',
  description: 'Program SMA',
  displayOrder: 3,
};

interface InMemoryUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  requestedProgramId: string | null;
  rejectionReason: string | null;
  tokenVersion: number;
}

describe('Auth HTTP Integration (AuthController + Guards + Validation + Rate Limit)', () => {
  let app: INestApplication;
  let usersByEmail: Map<string, InMemoryUser>;
  let usersById: Map<string, InMemoryUser>;
  let loginTracker: LoginAttemptTrackerService;

  beforeAll(async () => {
    usersByEmail = new Map();
    usersById = new Map();

    const activeStudentHash = await bcrypt.hash('student123', 10);
    const activeStudent: InMemoryUser = {
      id: 'student-active-1',
      fullName: 'Andi Pratama',
      email: 'andi@example.com',
      phone: '081234567890',
      passwordHash: activeStudentHash,
      role: UserRole.STUDENT,
      status: UserStatus.ACTIVE,
      requestedProgramId: PROGRAM_SMA.id,
      rejectionReason: null,
      tokenVersion: 1,
    };
    usersByEmail.set(activeStudent.email, activeStudent);
    usersById.set(activeStudent.id, activeStudent);

    const buildUserWithPrograms = (u: InMemoryUser | undefined) => {
      if (!u) return null;
      return {
        ...u,
        requestedProgram: u.requestedProgramId === PROGRAM_SMA.id ? PROGRAM_SMA : null,
        studentPrograms:
          u.status === UserStatus.ACTIVE && u.role === UserRole.STUDENT
            ? [{ program: PROGRAM_SMA }]
            : [],
      };
    };

    const prismaMock = {
      program: {
        findMany: jest.fn(async () => [PROGRAM_SMA]),
        findUnique: jest.fn(async ({ where }: { where: { id: string } }) =>
          where.id === PROGRAM_SMA.id ? PROGRAM_SMA : null,
        ),
      },
      user: {
        findUnique: jest.fn(
          async ({ where }: { where: { id?: string; email?: string } }) => {
            const u = where.id
              ? usersById.get(where.id)
              : where.email
                ? usersByEmail.get(where.email)
                : undefined;
            return buildUserWithPrograms(u);
          },
        ),
        create: jest.fn(async ({ data }: { data: Omit<InMemoryUser, 'id' | 'rejectionReason'> }) => {
          const created: InMemoryUser = {
            id: `user-${usersById.size + 1}`,
            rejectionReason: null,
            ...data,
          };
          usersByEmail.set(created.email, created);
          usersById.set(created.id, created);
          return buildUserWithPrograms(created);
        }),
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { id: string };
            data: Record<string, unknown>;
          }) => {
            const existing = usersById.get(where.id);
            if (!existing) throw new Error('User not found');
            const nextTokenVersion =
              typeof data.tokenVersion === 'object' &&
              data.tokenVersion !== null &&
              'increment' in data.tokenVersion
                ? existing.tokenVersion + (data.tokenVersion as { increment: number }).increment
                : existing.tokenVersion;

            const updated: InMemoryUser = {
              ...existing,
              ...(typeof data.fullName === 'string' ? { fullName: data.fullName } : {}),
              ...(typeof data.phone === 'string' ? { phone: data.phone } : {}),
              ...(typeof data.passwordHash === 'string' ? { passwordHash: data.passwordHash } : {}),
              ...(typeof data.requestedProgramId === 'string'
                ? { requestedProgramId: data.requestedProgramId }
                : {}),
              ...(data.rejectionReason !== undefined
                ? { rejectionReason: data.rejectionReason as string | null }
                : {}),
              ...(data.status ? { status: data.status as UserStatus } : {}),
              tokenVersion: nextTokenVersion,
            };
            usersByEmail.set(updated.email, updated);
            usersById.set(updated.id, updated);
            return buildUserWithPrograms(updated);
          },
        ),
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
              JWT_ACCESS_SECRET: 'integration-access-secret-at-least-32-chars',
              JWT_REFRESH_SECRET: 'integration-refresh-secret-at-least-32-chars',
              ADMIN_WHATSAPP_NUMBER: '6281234567890',
            }),
          ],
        }),
        ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
        PrismaModule,
        AuthModule,
      ],
      providers: [{ provide: APP_GUARD, useClass: NatSafeThrottlerGuard }],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(createGlobalValidationPipe());
    app.useGlobalFilters(new AllExceptionsFilter(new JsonLoggerService()));
    await app.init();

    loginTracker = moduleRef.get(LoginAttemptTrackerService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    loginTracker.clearAll();
  });

  it('GET /api/v1/auth/programs mengembalikan daftar program publik', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/auth/programs').expect(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].slug).toBe('sma');
  });

  it('POST /api/v1/auth/register memvalidasi DTO dalam Bahasa Indonesia baku', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'A',
        email: 'bukan-email',
        phone: '123',
        password: 'short',
        requestedProgramId: 'invalid-uuid',
      })
      .expect(400);

    expect(res.body.errorCode).toBe('VALIDATION_ERROR');
    expect(res.body.fieldErrors.email).toBeDefined();
    expect(res.body.fieldErrors.phone).toBeDefined();
    expect(res.body.fieldErrors.password).toBeDefined();
    expect(res.body.fieldErrors.requestedProgramId).toBeDefined();
  });

  it('siklus penuh login -> /me -> logout (forced kick-out via tokenVersion)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'andi@example.com', password: 'student123' })
      .expect(200);

    expect(loginRes.body.accountBlocked).toBe(false);
    const { accessToken, refreshToken } = loginRes.body;

    // Akses /me berhasil
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(meRes.body.user.email).toBe('andi@example.com');
    expect(meRes.body.user.activePrograms).toHaveLength(1);

    // Logout menaikkan tokenVersion
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    // Token lama langsung ditolak 401 SESSION_EXPIRED
    const kickedRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);
    expect(kickedRes.body.errorCode).toBe('SESSION_EXPIRED');

    // Refresh token lama juga langsung ditolak 401
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(401);
  });

  it('forced kick-out 403 ACCOUNT_DEACTIVATED saat akun murid dinonaktifkan di tengah sesi (AC-004)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'andi@example.com', password: 'student123' })
      .expect(200);

    const { accessToken } = loginRes.body;

    // Simulasi Admin menonaktifkan akun di DB
    const user = usersById.get('student-active-1')!;
    user.status = UserStatus.DEACTIVATED;
    user.tokenVersion += 1;

    const kickedRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
    expect(kickedRes.body.errorCode).toBe('ACCOUNT_DEACTIVATED');

    // Pulihkan status
    user.status = UserStatus.ACTIVE;
  });

  it('POST /api/v1/auth/register -> tolak duplikat 409 -> izinkan daftar ulang saat REJECTED (AC-001, AC-002)', async () => {
    // 1. Registrasi baru -> 201 PENDING
    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Dewi Lestari',
        email: 'dewi@example.com',
        phone: '081234567899',
        password: 'password123',
        requestedProgramId: PROGRAM_SMA.id,
      })
      .expect(201);
    expect(first.body.user.status).toBe(UserStatus.PENDING);

    // 2. Duplikat saat PENDING -> 409 EMAIL_ALREADY_REGISTERED
    const dup = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Dewi Duplikat',
        email: 'dewi@example.com',
        phone: '081234567899',
        password: 'password123',
        requestedProgramId: PROGRAM_SMA.id,
      })
      .expect(409);
    expect(dup.body.errorCode).toBe('EMAIL_ALREADY_REGISTERED');
    expect(dup.body.fieldErrors.email).toBeDefined();

    // 3. Simulasi Admin menolak akun -> login menampilkan status REJECTED tanpa JWT (AC-003)
    const dewi = usersByEmail.get('dewi@example.com')!;
    dewi.status = UserStatus.REJECTED;
    dewi.rejectionReason = 'Belum terdaftar sebagai peserta kelas aktif';

    const rejectedLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'dewi@example.com', password: 'password123' })
      .expect(200);
    expect(rejectedLogin.body.accountBlocked).toBe(true);
    expect(rejectedLogin.body.accessToken).toBeNull();
    expect(rejectedLogin.body.user.rejectionReason).toBe(
      'Belum terdaftar sebagai peserta kelas aktif',
    );

    // 4. Daftar ulang email REJECTED -> 201 PENDING & rejectionReason di-reset
    const rereg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'Dewi Daftar Ulang',
        email: 'dewi@example.com',
        phone: '081234567800',
        password: 'newpassword123',
        requestedProgramId: PROGRAM_SMA.id,
      })
      .expect(201);
    expect(rereg.body.user.status).toBe(UserStatus.PENDING);
    expect(rereg.body.user.rejectionReason).toBeNull();
  });

  it('POST /api/v1/auth/login memblokir 429 setelah 5 kali gagal untuk email yang sama', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'andi@example.com', password: 'salahpassword' })
        .expect(401);
    }

    const blocked = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'andi@example.com', password: 'student123' })
      .expect(429);
    expect(blocked.body.errorCode).toBe('TOO_MANY_LOGIN_ATTEMPTS');
  });
});
