import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OwnershipGuard } from './guards/ownership.guard';
import { RolesGuard } from './guards/roles.guard';
import { LoginAttemptTrackerService } from './rate-limit/login-attempt-tracker.service';

@Global()
@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    OwnershipGuard,
    LoginAttemptTrackerService,
  ],
  exports: [
    JwtModule,
    AuthService,
    JwtAuthGuard,
    RolesGuard,
    OwnershipGuard,
    LoginAttemptTrackerService,
  ],
})
export class AuthModule {}
