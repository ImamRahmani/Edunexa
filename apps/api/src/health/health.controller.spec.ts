import { HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { StorageService } from '../common/storage/storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

function createMockResponse() {
  const status = jest.fn().mockReturnThis();
  const json = jest.fn().mockReturnThis();
  return { res: { status, json } as unknown as Response, status, json };
}

describe('HealthController', () => {
  it('mengembalikan 200 OK ketika database dan storage sehat', async () => {
    const prisma = { ping: jest.fn().mockResolvedValue(true) } as unknown as PrismaService;
    const storage = { checkWritable: jest.fn().mockResolvedValue(true) } as unknown as StorageService;
    const controller = new HealthController(prisma, storage);
    const { res, status, json } = createMockResponse();

    await controller.check(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'ok',
        service: 'edunexa-api',
        database: 'up',
        storage: 'ready',
      }),
    );
  });

  it('mengembalikan 503 ketika database gagal dihubungi', async () => {
    const prisma = { ping: jest.fn().mockResolvedValue(false) } as unknown as PrismaService;
    const storage = { checkWritable: jest.fn().mockResolvedValue(true) } as unknown as StorageService;
    const controller = new HealthController(prisma, storage);
    const { res, status, json } = createMockResponse();

    await controller.check(res);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'degraded',
        database: 'down',
        storage: 'ready',
      }),
    );
  });
});
