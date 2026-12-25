import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { HttpLoggingInterceptor } from './common/logger/http-logging.interceptor';
import { JsonLoggerService } from './common/logger/json-logger.service';
import { createGlobalValidationPipe } from './common/pipes/validation.pipe';

async function bootstrap(): Promise<void> {
  const logger = new JsonLoggerService();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger,
  });

  const configService = app.get(ConfigService);
  const port = configService.get<number>('PORT', 3000);
  const corsOriginRaw = configService.get<string>('CORS_ORIGIN', 'http://localhost:8080');
  const corsOrigins = corsOriginRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  // Trust 1 hop (reverse proxy Caddy) agar IP asli klien terbaca akurat untuk rate limit (ADR-007)
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: corsOrigins.length > 0 ? corsOrigins : false,
    credentials: true,
  });

  app.useGlobalPipes(createGlobalValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter(logger));
  app.useGlobalInterceptors(new HttpLoggingInterceptor(logger));
  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');
  logger.info(`Edunexa API listening on port ${port}`, { prefix: '/api/v1' }, 'Bootstrap');
}

bootstrap().catch((error) => {
  process.stderr.write(
    `${JSON.stringify({
      timestampUtc: new Date().toISOString(),
      level: 'error',
      service: 'edunexa-api',
      context: 'Bootstrap',
      message: error instanceof Error ? error.message : 'Gagal memulai aplikasi.',
    })}\n`,
  );
  process.exit(1);
});
