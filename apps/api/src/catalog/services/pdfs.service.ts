import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContentStatus, Prisma, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { validateFileMagicBytes } from '../../common/storage/file-validator.util';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreatePdfModuleDto,
  UpdatePdfModuleDto,
  UploadedFilePayload,
} from '../dto/pdf-module.dto';
import { ListMaterialsQueryDto } from '../dto/video.dto';

const PDF_INCLUDE = {
  topic: {
    select: {
      id: true,
      title: true,
      subjectId: true,
      subject: {
        select: {
          id: true,
          name: true,
          programId: true,
          program: { select: { id: true, slug: true, name: true } },
        },
      },
    },
  },
  createdBy: {
    select: { id: true, fullName: true, role: true },
  },
} satisfies Prisma.PdfModuleInclude;

type PdfWithMeta = Prisma.PdfModuleGetPayload<{ include: typeof PDF_INCLUDE }>;

@Injectable()
export class PdfsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  private serializePdf(pdf: PdfWithMeta, actor: AuthenticatedUser) {
    const isOwnedByMe = pdf.createdById === actor.id;
    const canManage = actor.role === UserRole.ADMIN || isOwnedByMe;

    return {
      id: pdf.id,
      topicId: pdf.topicId,
      title: pdf.title,
      originalFilename: pdf.originalFilename,
      fileSizeBytes: pdf.fileSizeBytes,
      status: pdf.status,
      displayOrder: pdf.displayOrder,
      streamPath: `/media/pdfs/${pdf.id}/stream`,
      createdAt: pdf.createdAt,
      updatedAt: pdf.updatedAt,
      topic: pdf.topic,
      createdBy: pdf.createdBy,
      isOwnedByMe,
      canEdit: canManage,
      canDelete: canManage,
    };
  }

  private validatePdfOrThrow(file: UploadedFilePayload | undefined): UploadedFilePayload {
    if (!file || !file.buffer) {
      throw new BadRequestException({
        errorCode: 'FILE_REQUIRED',
        message: 'Berkas PDF wajib diunggah.',
        fieldErrors: { file: 'Pilih file berformat .pdf (maksimal 10 MB).' },
      });
    }

    const validation = validateFileMagicBytes('pdf', file.buffer, file.originalname);
    if (!validation.valid) {
      throw new BadRequestException({
        errorCode: validation.errorCode ?? 'INVALID_PDF_FILE',
        message: validation.message ?? 'Berkas PDF tidak valid.',
        fieldErrors: { file: validation.message ?? 'Berkas PDF tidak valid.' },
      });
    }

    return file;
  }

  async findAll(query: ListMaterialsQueryDto, actor: AuthenticatedUser) {
    const where: Prisma.PdfModuleWhereInput = {};
    if (query.topicId) {
      where.topicId = query.topicId;
    } else if (query.subjectId) {
      where.topic = { subjectId: query.subjectId };
    } else if (query.programId) {
      where.topic = { subject: { programId: query.programId } };
    }
    if (query.status) {
      where.status = query.status;
    }

    const pdfModules = await this.prisma.pdfModule.findMany({
      where,
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'desc' }],
      include: PDF_INCLUDE,
    });

    return {
      pdfModules: pdfModules.map((pdf) => this.serializePdf(pdf, actor)),
    };
  }

  async create(
    dto: CreatePdfModuleDto,
    file: UploadedFilePayload | undefined,
    actor: AuthenticatedUser,
  ) {
    const validatedFile = this.validatePdfOrThrow(file);

    const topic = await this.prisma.topic.findUnique({ where: { id: dto.topicId } });
    if (!topic) {
      throw new BadRequestException({
        errorCode: 'TOPIC_NOT_FOUND',
        message: 'Bab/Topik yang dipilih tidak ditemukan.',
        fieldErrors: { topicId: 'Pilih bab/topik yang valid.' },
      });
    }

    let displayOrder = dto.displayOrder;
    if (displayOrder === undefined) {
      const aggregate = await this.prisma.pdfModule.aggregate({
        where: { topicId: dto.topicId },
        _max: { displayOrder: true },
      });
      displayOrder = (aggregate._max.displayOrder ?? 0) + 1;
    }

    const storageKey = await this.storageService.saveFile('pdfs', validatedFile.buffer, 'pdf');

    try {
      const created = await this.prisma.pdfModule.create({
        data: {
          topicId: dto.topicId,
          title: dto.title,
          storageKey,
          originalFilename: validatedFile.originalname.slice(0, 255),
          fileSizeBytes: validatedFile.buffer.length,
          status: dto.status ?? ContentStatus.DRAFT,
          displayOrder,
          createdById: actor.id,
        },
        include: PDF_INCLUDE,
      });

      return {
        message: 'Modul PDF berhasil diunggah.',
        pdfModule: this.serializePdf(created, actor),
      };
    } catch (error) {
      await this.storageService.deleteFile('pdfs', storageKey);
      throw error;
    }
  }

  async update(
    id: string,
    dto: UpdatePdfModuleDto,
    file: UploadedFilePayload | undefined,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.pdfModule.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'PDF_NOT_FOUND',
        message: 'Modul PDF tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (dto.topicId && dto.topicId !== existing.topicId) {
      const topic = await this.prisma.topic.findUnique({ where: { id: dto.topicId } });
      if (!topic) {
        throw new BadRequestException({
          errorCode: 'TOPIC_NOT_FOUND',
          message: 'Bab/Topik yang dipilih tidak ditemukan.',
          fieldErrors: { topicId: 'Pilih bab/topik yang valid.' },
        });
      }
    }

    let newStorageKey: string | undefined;
    let fileUpdate:
      | { storageKey: string; originalFilename: string; fileSizeBytes: number }
      | undefined;

    if (file) {
      const validatedFile = this.validatePdfOrThrow(file);
      newStorageKey = await this.storageService.saveFile('pdfs', validatedFile.buffer, 'pdf');
      fileUpdate = {
        storageKey: newStorageKey,
        originalFilename: validatedFile.originalname.slice(0, 255),
        fileSizeBytes: validatedFile.buffer.length,
      };
    }

    try {
      const updated = await this.prisma.pdfModule.update({
        where: { id },
        data: {
          ...(dto.topicId !== undefined ? { topicId: dto.topicId } : {}),
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.displayOrder !== undefined ? { displayOrder: dto.displayOrder } : {}),
          ...(fileUpdate ?? {}),
        },
        include: PDF_INCLUDE,
      });

      if (newStorageKey) {
        await this.storageService.deleteFile('pdfs', existing.storageKey);
      }

      return {
        message: 'Modul PDF berhasil diperbarui.',
        pdfModule: this.serializePdf(updated, actor),
      };
    } catch (error) {
      if (newStorageKey) {
        await this.storageService.deleteFile('pdfs', newStorageKey);
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.pdfModule.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        errorCode: 'PDF_NOT_FOUND',
        message: 'Modul PDF tidak ditemukan.',
        fieldErrors: {},
      });
    }

    await this.prisma.pdfModule.delete({ where: { id } });
    await this.storageService.deleteFile('pdfs', existing.storageKey);

    return {
      message: 'Modul PDF berhasil dihapus.',
    };
  }
}
