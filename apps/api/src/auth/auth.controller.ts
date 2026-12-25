import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
  AuthenticatedUser,
  AuthLoginResponse,
  AuthMeResponse,
  AuthProgramItem,
  AuthRegisterResponse,
  AuthTokensResponse,
} from './auth.types';
import { CurrentUser } from './decorators/current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Endpoint publik read-only untuk mengisi dropdown Program pada registrasi Murid (MOB-02).
   */
  @Get('programs')
  getPublicPrograms(): Promise<{ items: AuthProgramItem[] }> {
    return this.authService.getPublicPrograms();
  }

  /**
   * Registrasi mandiri Murid (ADR-007: NAT-safe 30 req/jam per IP).
   */
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { ttl: 3_600_000, limit: 30 } })
  register(@Body() dto: RegisterDto): Promise<AuthRegisterResponse> {
    return this.authService.register(dto);
  }

  /**
   * Login Murid (Android) & Admin/Tentor (Web).
   * ADR-007: 5 gagal login/15 menit per email + lapis kedua longgar 60 req/menit per IP.
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  login(@Body() dto: LoginDto): Promise<AuthLoginResponse> {
    return this.authService.login(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  refresh(@Body() dto: RefreshTokenDto): Promise<AuthTokensResponse> {
    return this.authService.refresh(dto);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  logout(@CurrentUser() user: AuthenticatedUser): Promise<{ message: string }> {
    return this.authService.logout(user.id);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<AuthMeResponse> {
    return this.authService.getMe(user.id);
  }
}
