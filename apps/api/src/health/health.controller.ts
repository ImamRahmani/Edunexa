import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Response } from 'express';
import { StorageService } from '../common/storage/storage.service';
import { formatWitaIso, toWitaDateString } from '../common/utils/wita-time.util';
import { PrismaService } from '../prisma/prisma.service';

@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Get()
  async check(@Res() res: Response): Promise<void> {
    const [dbUp, storageReady] = await Promise.all([
      this.prisma.ping(),
      this.storage.checkWritable(),
    ]);

    const nowUtc = new Date();
    const healthy = dbUp && storageReady;

    res.status(healthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json({
      status: healthy ? 'ok' : 'degraded',
      service: 'edunexa-api',
      database: dbUp ? 'up' : 'down',
      storage: storageReady ? 'ready' : 'unavailable',
      serverTimeUtc: nowUtc.toISOString(),
      serverTimeWita: formatWitaIso(nowUtc),
      witaDate: toWitaDateString(nowUtc),
    });
  }
}
