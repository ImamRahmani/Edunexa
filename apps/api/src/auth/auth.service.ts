import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import {
  AuthLoginResponse,
  AuthMeResponse,
  AuthProgramItem,
  AuthRegisterResponse,
  AuthTokensResponse,
  AuthUserProfile,
  JwtTokenPayload,
} from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { LoginAttemptTrackerService } from './rate-limit/login-attempt-tracker.service';

const BCRYPT_COST_FACTOR = 10;
const ACCESS_TOKEN_EXPIRES_IN = '15m';
const REFRESH_TOKEN_EXPIRES_IN = '7d';

const PROGRAM_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  displayOrder: true,
} satisfies Prisma.ProgramSelect;

const USER_PROFILE_INCLUDE = {
  requestedProgram: { select: PROGRAM_SELECT },
  studentPrograms: {
    include: { program: { select: PROGRAM_SELECT } },
    orderBy: { program: { displayOrder: 'asc' as const } },
  },
} satisfies Prisma.UserInclude;

type UserWithPrograms = Prisma.UserGetPayload<{ include: typeof USER_PROFILE_INCLUDE }>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly loginAttemptTracker: LoginAttemptTrackerService,
  ) {}

  async getPublicPrograms(): Promise<{ items: AuthProgramItem[] }> {
    const programs = await this.prisma.program.findMany({
      select: PROGRAM_SELECT,
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
    return { items: programs };
  }

  async register(dto: RegisterDto): Promise<AuthRegisterResponse> {
    const program = await this.prisma.program.findUnique({
      where: { id: dto.requestedProgramId },
      select: { id: true },
    });

    if (!program) {
      throw new BadRequestException({
        errorCode: 'VALIDATION_ERROR',
        message: 'Program yang dipilih tidak ditemukan.',
        fieldErrors: {
          requestedProgramId: 'Program yang dipilih tidak ditemukan.',
        },
      });
    }

    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true, status: true },
    });

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST_FACTOR);

    if (existing) {
      // BR-001: Email berstatus Ditolak (REJECTED) diizinkan mendaftar ulang pada baris yang sama
      if (existing.role === UserRole.STUDENT && existing.status === UserStatus.REJECTED) {
        const updatedUser = await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            fullName: dto.fullName.trim(),
            phone: dto.phone.trim(),
            passwordHash,
            requestedProgramId: dto.requestedProgramId,
            rejectionReason: null,
            status: UserStatus.PENDING,
            tokenVersion: { increment: 1 },
          },
          include: USER_PROFILE_INCLUDE,
        });

        return {
          message:
            'Pendaftaran ulang berhasil dikirim. Akun Anda sedang menunggu persetujuan Admin.',
          user: this.formatUserProfile(updatedUser),
          adminWhatsappNumber: this.getAdminWhatsappNumber(),
        };
      }

      throw new ConflictException({
        errorCode: 'EMAIL_ALREADY_REGISTERED',
        message: 'Alamat email sudah terdaftar di sistem.',
        fieldErrors: {
          email: 'Alamat email ini sudah terdaftar.',
        },
      });
    }

    const createdUser = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        phone: dto.phone.trim(),
        passwordHash,
        role: UserRole.STUDENT,
        status: UserStatus.PENDING,
        requestedProgramId: dto.requestedProgramId,
        tokenVersion: 1,
      },
      include: USER_PROFILE_INCLUDE,
    });

    return {
      message: 'Pendaftaran berhasil dikirim. Akun Anda sedang menunggu persetujuan Admin.',
      user: this.formatUserProfile(createdUser),
      adminWhatsappNumber: this.getAdminWhatsappNumber(),
    };
  }

  async login(dto: LoginDto): Promise<AuthLoginResponse> {
    const email = dto.email.trim().toLowerCase();
    this.loginAttemptTracker.assertNotBlocked(email);

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: USER_PROFILE_INCLUDE,
    });

    if (!user) {
      this.loginAttemptTracker.recordFailure(email);
      throw new UnauthorizedException({
        errorCode: 'INVALID_CREDENTIALS',
        message: 'Email atau kata sandi tidak sesuai.',
        fieldErrors: {},
      });
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      this.loginAttemptTracker.recordFailure(email);
      throw new UnauthorizedException({
        errorCode: 'INVALID_CREDENTIALS',
        message: 'Email atau kata sandi tidak sesuai.',
        fieldErrors: {},
      });
    }

    // Reset counter kegagalan login per email begitu kredensial valid (ADR-007)
    this.loginAttemptTracker.reset(email);

    const adminWhatsappNumber = this.getAdminWhatsappNumber();

    // Kesepakatan Teknis #2: Murid non-aktif menerima respons status khusus untuk MOB-03 tanpa token
    if (user.role === UserRole.STUDENT && user.status !== UserStatus.ACTIVE) {
      return {
        accountBlocked: true,
        accessToken: null,
        refreshToken: null,
        user: this.formatUserProfile(user),
        adminWhatsappNumber,
      };
    }

    // AC-027: Tentor/Admin non-aktif langsung ditolak 403 saat login
    if (user.status === UserStatus.DEACTIVATED) {
      throw new ForbiddenException({
        errorCode: 'ACCOUNT_DEACTIVATED',
        message: 'Akun Anda telah dinonaktifkan oleh Admin. Silakan hubungi Admin Edunexa.',
        fieldErrors: {},
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException({
        errorCode: 'ACCOUNT_NOT_ACTIVE',
        message: 'Akun Anda belum aktif. Silakan hubungi Admin Edunexa.',
        fieldErrors: {},
      });
    }

    const tokens = await this.issueTokens(user.id, user.role, user.tokenVersion);

    return {
      accountBlocked: false,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: this.formatUserProfile(user),
      adminWhatsappNumber,
    };
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthTokensResponse> {
    let payload: JwtTokenPayload;
    try {
      const secret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
      payload = await this.jwtService.verifyAsync<JwtTokenPayload>(dto.refreshToken, { secret });
    } catch {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    if (payload.type !== 'refresh' || !payload.sub) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Refresh token tidak valid. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        status: true,
        tokenVersion: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Akun tidak ditemukan. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    if (user.status === UserStatus.DEACTIVATED) {
      throw new ForbiddenException({
        errorCode: 'ACCOUNT_DEACTIVATED',
        message: 'Akun Anda telah dinonaktifkan oleh Admin. Silakan hubungi Admin Edunexa.',
        fieldErrors: {},
      });
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException({
        errorCode: 'ACCOUNT_NOT_ACTIVE',
        message: 'Akun Anda belum aktif. Anda tidak memiliki akses ke fitur ini.',
        fieldErrors: {},
      });
    }

    if (user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    return this.issueTokens(user.id, user.role, user.tokenVersion);
  }

  async logout(userId: string): Promise<{ message: string }> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
      select: { id: true },
    });

    return { message: 'Anda telah berhasil keluar dari sistem.' };
  }

  async getMe(userId: string): Promise<AuthMeResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: USER_PROFILE_INCLUDE,
    });

    if (!user) {
      throw new UnauthorizedException({
        errorCode: 'SESSION_EXPIRED',
        message: 'Akun tidak ditemukan. Silakan masuk kembali.',
        fieldErrors: {},
      });
    }

    return {
      user: this.formatUserProfile(user),
      adminWhatsappNumber: this.getAdminWhatsappNumber(),
    };
  }

  private async issueTokens(
    userId: string,
    role: UserRole,
    tokenVersion: number,
  ): Promise<AuthTokensResponse> {
    const accessSecret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const refreshSecret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        {
          sub: userId,
          role,
          tokenVersion,
          type: 'access',
        } satisfies JwtTokenPayload,
        { secret: accessSecret, expiresIn: ACCESS_TOKEN_EXPIRES_IN },
      ),
      this.jwtService.signAsync(
        {
          sub: userId,
          role,
          tokenVersion,
          type: 'refresh',
        } satisfies JwtTokenPayload,
        { secret: refreshSecret, expiresIn: REFRESH_TOKEN_EXPIRES_IN },
      ),
    ]);

    return { accessToken, refreshToken };
  }

  private getAdminWhatsappNumber(): string {
    return this.configService.getOrThrow<string>('ADMIN_WHATSAPP_NUMBER');
  }

  private formatUserProfile(user: UserWithPrograms): AuthUserProfile {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      requestedProgram: user.requestedProgram
        ? {
            id: user.requestedProgram.id,
            slug: user.requestedProgram.slug,
            name: user.requestedProgram.name,
            description: user.requestedProgram.description,
            displayOrder: user.requestedProgram.displayOrder,
          }
        : null,
      activePrograms: user.studentPrograms.map((sp) => ({
        id: sp.program.id,
        slug: sp.program.slug,
        name: sp.program.name,
        description: sp.program.description,
        displayOrder: sp.program.displayOrder,
      })),
      rejectionReason: user.rejectionReason,
    };
  }
}
