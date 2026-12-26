import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from './auth/auth.module';
import { NatSafeThrottlerGuard } from './auth/rate-limit/nat-safe-throttler.guard';
import { CatalogModule } from './catalog/catalog.module';
import { StorageModule } from './common/storage/storage.module';
import { validateEnv } from './config/env.validation';
import { HealthModule } from './health/health.module';
import { LiveClassModule } from './live-class/live-class.module';
import { PrismaModule } from './prisma/prisma.module';
import { QuizModule } from './quiz/quiz.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env', '../../.env'],
      validate: validateEnv,
    }),
    // ADR-007: Default 120 req/menit per userId (atau IP untuk endpoint publik)
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000,
        limit: 120,
      },
    ]),
    PrismaModule,
    StorageModule,
    AuthModule,
    UsersModule,
    CatalogModule,
    QuizModule,
    LiveClassModule,
    HealthModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: NatSafeThrottlerGuard,
    },
  ],
})
export class AppModule {}
