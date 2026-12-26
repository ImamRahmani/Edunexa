import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContentStatus, UserRole } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AuthenticatedUser } from '../../auth/auth.types';
import { sanitizeStorageKey } from '../../common/storage/file-validator.util';
import { StorageService } from '../../common/storage/storage.service';
import { PrismaService } from '../../prisma/prisma.service';

export interface MediaStreamPayload {
  stream: fs.ReadStream;
  mimeType: string;
  contentDisposition: string;
  contentLength?: number;
}

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
  ) {}

  private buildContentDisposition(filename: string, asDownload: boolean): string {
    const dispositionType = asDownload ? 'attachment' : 'inline';
    const cleaned = (filename || 'dokumen.pdf').replace(/[\r\n"]/g, '').trim() || 'dokumen.pdf';
    const asciiFallback = cleaned.replace(/[^\x20-\x7e]/g, '_');
    const encodedUtf8 = encodeURIComponent(cleaned);
    return `${dispositionType}; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
  }

  /**
   * ADR-006: Streaming PDF terautentikasi.
   * Murid wajib memiliki Program aktif terkait DAN status modul PUBLISHED.
   */
  async getPdfStream(
    pdfId: string,
    actor: AuthenticatedUser,
    asDownload: boolean,
  ): Promise<MediaStreamPayload> {
    const pdf = await this.prisma.pdfModule.findUnique({
      where: { id: pdfId },
      include: {
        topic: {
          select: {
            subject: {
              select: { programId: true },
            },
          },
        },
      },
    });

    if (!pdf) {
      throw new NotFoundException({
        errorCode: 'PDF_NOT_FOUND',
        message: 'Modul PDF tidak ditemukan.',
        fieldErrors: {},
      });
    }

    if (actor.role === UserRole.STUDENT) {
      if (pdf.status !== ContentStatus.PUBLISHED) {
        throw new ForbiddenException({
          errorCode: 'MEDIA_FORBIDDEN',
          message: 'Anda tidak memiliki akses ke modul PDF ini.',
          fieldErrors: {},
        });
      }

      const programId = pdf.topic.subject.programId;
      const membership = await this.prisma.studentProgram.findUnique({
        where: {
          userId_programId: {
            userId: actor.id,
            programId,
          },
        },
      });

      if (!membership) {
        throw new ForbiddenException({
          errorCode: 'MEDIA_FORBIDDEN',
          message: 'Modul PDF ini berada di luar program aktif Anda.',
          fieldErrors: {},
        });
      }
    }

    if (!this.storageService.exists('pdfs', pdf.storageKey)) {
      throw new NotFoundException({
        errorCode: 'MEDIA_FILE_NOT_FOUND',
        message: 'Berkas PDF tidak tersedia di penyimpanan server.',
        fieldErrors: {},
      });
    }

    return {
      stream: this.storageService.createReadStream('pdfs', pdf.storageKey),
      mimeType: 'application/pdf',
      contentDisposition: this.buildContentDisposition(pdf.originalFilename, asDownload),
      contentLength: pdf.fileSizeBytes,
    };
  }

  /**
   * ADR-006: Streaming gambar soal/pembahasan terautentikasi.
   */
  async getImageStream(rawKey: string, actor: AuthenticatedUser): Promise<MediaStreamPayload> {
    let safeKey: string;
    try {
      safeKey = sanitizeStorageKey(rawKey);
    } catch {
      throw new BadRequestException({
        errorCode: 'INVALID_STORAGE_KEY',
        message: 'Kunci berkas gambar tidak valid.',
        fieldErrors: {},
      });
    }

    const ext = path.extname(safeKey).toLowerCase();
    if (ext !== '.jpg' && ext !== '.jpeg' && ext !== '.png') {
      throw new BadRequestException({
        errorCode: 'INVALID_STORAGE_KEY',
        message: 'Format gambar yang diminta tidak didukung.',
        fieldErrors: {},
      });
    }

    if (actor.role === UserRole.STUDENT) {
      const memberships = await this.prisma.studentProgram.findMany({
        where: { userId: actor.id },
        select: { programId: true },
      });
      const activeProgramIds = memberships.map((m) => m.programId);

      const accessibleQuestion = await this.prisma.question.findFirst({
        where: {
          OR: [{ questionImageKey: safeKey }, { explanationImageKey: safeKey }],
          AND: [
            {
              OR: [
                {
                  deletedAt: null,
                  packageQuestions: {
                    some: {
                      package: {
                        status: ContentStatus.PUBLISHED,
                        deletedAt: null,
                        programId: { in: activeProgramIds },
                      },
                    },
                  },
                },
                {
                  attemptAnswers: {
                    some: {
                      attempt: { userId: actor.id },
                    },
                  },
                },
              ],
            },
          ],
        },
        select: { id: true },
      });

      if (!accessibleQuestion) {
        // ADR-003 & AUD-M3-003: Fallback ke snapshot riwayat SUBMITTED milik murid
        // agar gambar soal/pembahasan lama tetap dapat diakses meski gambar soal diperbarui.
        const submittedAttempts = await this.prisma.quizAttempt.findMany({
          where: {
            userId: actor.id,
            status: 'SUBMITTED',
          },
          select: { resultSnapshotJson: true },
        });

        const allowedBySnapshot = submittedAttempts.some((att) => {
          const snapshot = att.resultSnapshotJson as {
            items?: Array<{ questionImageKey?: string | null; explanationImageKey?: string | null }>;
          } | null;
          return Boolean(
            snapshot?.items?.some(
              (item) => item.questionImageKey === safeKey || item.explanationImageKey === safeKey,
            ),
          );
        });

        if (!allowedBySnapshot) {
          throw new ForbiddenException({
            errorCode: 'MEDIA_FORBIDDEN',
            message: 'Anda tidak memiliki akses ke gambar ini.',
            fieldErrors: {},
          });
        }
      }
    }

    if (!this.storageService.exists('images', safeKey)) {
      throw new NotFoundException({
        errorCode: 'MEDIA_FILE_NOT_FOUND',
        message: 'Berkas gambar tidak tersedia di penyimpanan server.',
        fieldErrors: {},
      });
    }

    return {
      stream: this.storageService.createReadStream('images', safeKey),
      mimeType: ext === '.png' ? 'image/png' : 'image/jpeg',
      contentDisposition: this.buildContentDisposition(safeKey, false),
    };
  }
}
