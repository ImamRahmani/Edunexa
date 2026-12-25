import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser, OwnershipCheckConfig, OwnershipResource } from '../auth.types';
import { OWNERSHIP_KEY } from '../decorators/ownership.decorator';

interface RequestWithUser extends Request {
  user?: AuthenticatedUser;
}

@Injectable()
export class OwnershipGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.getAllAndOverride<OwnershipCheckConfig | undefined>(
      OWNERSHIP_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!config) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException({
        errorCode: 'FORBIDDEN',
        message: 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.',
        fieldErrors: {},
      });
    }

    // BR-003: Admin berhak mengubah/menghapus seluruh konten
    if (user.role === UserRole.ADMIN) {
      return true;
    }

    if (user.role !== UserRole.TENTOR) {
      throw new ForbiddenException({
        errorCode: 'FORBIDDEN',
        message: 'Anda tidak memiliki hak akses untuk melakukan tindakan ini.',
        fieldErrors: {},
      });
    }

    const paramName = config.paramName ?? 'id';
    const rawId = request.params?.[paramName];
    const resourceId = Array.isArray(rawId) ? rawId[0] : rawId;

    if (!resourceId) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'Data yang diminta tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const ownerId = await this.findOwnerId(config.resource, resourceId);

    if (ownerId === null) {
      throw new NotFoundException({
        errorCode: 'NOT_FOUND',
        message: 'Data yang diminta tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (ownerId !== user.id) {
      throw new ForbiddenException({
        errorCode: 'FORBIDDEN_OWNERSHIP',
        message: 'Hanya pembuat atau Admin yang dapat mengubah atau menghapus data ini.',
        fieldErrors: {},
      });
    }

    return true;
  }

  private async findOwnerId(resource: OwnershipResource, id: string): Promise<string | null> {
    switch (resource) {
      case 'topic': {
        const record = await this.prisma.topic.findUnique({
          where: { id },
          select: { createdById: true },
        });
        return record?.createdById ?? null;
      }
      case 'video': {
        const record = await this.prisma.video.findUnique({
          where: { id },
          select: { createdById: true },
        });
        return record?.createdById ?? null;
      }
      case 'pdfModule': {
        const record = await this.prisma.pdfModule.findUnique({
          where: { id },
          select: { createdById: true },
        });
        return record?.createdById ?? null;
      }
      case 'question': {
        const record = await this.prisma.question.findFirst({
          where: { id, deletedAt: null },
          select: { createdById: true },
        });
        return record?.createdById ?? null;
      }
      case 'quizPackage': {
        const record = await this.prisma.quizPackage.findFirst({
          where: { id, deletedAt: null },
          select: { createdById: true },
        });
        return record?.createdById ?? null;
      }
      case 'liveClass': {
        const record = await this.prisma.liveClass.findUnique({
          where: { id },
          select: { createdById: true },
        });
        return record?.createdById ?? null;
      }
    }
  }
}
