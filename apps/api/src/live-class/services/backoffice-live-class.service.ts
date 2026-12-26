import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import {
  formatWitaIso,
  parseWitaDateTimeToUtc,
  toWitaDateString,
  toWitaTimeString,
} from '../../common/utils/wita-time.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateLiveClassDto,
  ListBackofficeLiveClassesQueryDto,
  UpdateLiveClassDto,
} from '../dto/live-class.dto';
import { computeLiveClassTiming, validateZoomUrl } from '../utils/live-class.util';

const LIVE_CLASS_INCLUDE = {
  program: {
    select: { id: true, slug: true, name: true, displayOrder: true },
  },
  createdBy: {
    select: { id: true, fullName: true, role: true },
  },
} satisfies Prisma.LiveClassInclude;

type LiveClassWithRelations = Prisma.LiveClassGetPayload<{
  include: typeof LIVE_CLASS_INCLUDE;
}>;

@Injectable()
export class BackofficeLiveClassService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeOptionalText(value: string | null | undefined): string | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }

  private resolveTimeWindow(
    input: {
      dateWita?: string;
      startTimeWita?: string;
      endTimeWita?: string;
      startAt?: string;
      endAt?: string;
    },
    fallback?: { startAt: Date; endAt: Date },
  ): { startAt: Date; endAt: Date } {
    const fieldErrors: Record<string, string> = {};

    const hasWitaParts =
      input.dateWita !== undefined ||
      input.startTimeWita !== undefined ||
      input.endTimeWita !== undefined;
    const hasIsoParts = input.startAt !== undefined || input.endAt !== undefined;

    let startAt: Date | null = null;
    let endAt: Date | null = null;

    if (hasWitaParts) {
      const dateStr = input.dateWita ?? (fallback ? toWitaDateString(fallback.startAt) : '');
      const startStr = input.startTimeWita ?? (fallback ? toWitaTimeString(fallback.startAt) : '');
      const endStr = input.endTimeWita ?? (fallback ? toWitaTimeString(fallback.endAt) : '');

      if (!dateStr.trim()) {
        fieldErrors.dateWita = 'Tanggal jadwal (WITA) wajib diisi.';
      }
      if (!startStr.trim()) {
        fieldErrors.startTimeWita = 'Jam mulai (WITA) wajib diisi.';
      }
      if (!endStr.trim()) {
        fieldErrors.endTimeWita = 'Jam selesai (WITA) wajib diisi.';
      }

      if (Object.keys(fieldErrors).length === 0) {
        try {
          startAt = parseWitaDateTimeToUtc(dateStr, startStr);
        } catch {
          fieldErrors.startTimeWita =
            'Format tanggal (YYYY-MM-DD) atau jam mulai (HH:mm) WITA tidak valid.';
        }

        try {
          endAt = parseWitaDateTimeToUtc(dateStr, endStr);
        } catch {
          fieldErrors.endTimeWita =
            'Format tanggal (YYYY-MM-DD) atau jam selesai (HH:mm) WITA tidak valid.';
        }
      }
    } else if (hasIsoParts) {
      if (input.startAt !== undefined) {
        const parsedStart = new Date(input.startAt);
        if (Number.isNaN(parsedStart.getTime())) {
          fieldErrors.startAt = 'Format waktu mulai tidak valid.';
        } else {
          startAt = parsedStart;
        }
      } else if (fallback) {
        startAt = fallback.startAt;
      } else {
        fieldErrors.startAt = 'Waktu mulai wajib diisi.';
      }

      if (input.endAt !== undefined) {
        const parsedEnd = new Date(input.endAt);
        if (Number.isNaN(parsedEnd.getTime())) {
          fieldErrors.endAt = 'Format waktu selesai tidak valid.';
        } else {
          endAt = parsedEnd;
        }
      } else if (fallback) {
        endAt = fallback.endAt;
      } else {
        fieldErrors.endAt = 'Waktu selesai wajib diisi.';
      }
    } else if (fallback) {
      startAt = fallback.startAt;
      endAt = fallback.endAt;
    } else {
      fieldErrors.dateWita = 'Tanggal jadwal (WITA) wajib diisi.';
      fieldErrors.startTimeWita = 'Jam mulai (WITA) wajib diisi.';
      fieldErrors.endTimeWita = 'Jam selesai (WITA) wajib diisi.';
    }

    if (Object.keys(fieldErrors).length > 0 || !startAt || !endAt) {
      throw new BadRequestException({
        errorCode: 'VALIDATION_ERROR',
        message: 'Data waktu jadwal Live Class (WITA) belum lengkap atau tidak valid.',
        fieldErrors,
      });
    }

    if (endAt.getTime() <= startAt.getTime()) {
      const errorKey = hasIsoParts && !hasWitaParts ? 'endAt' : 'endTimeWita';
      throw new BadRequestException({
        errorCode: 'INVALID_LIVE_CLASS_TIME_RANGE',
        message: 'Waktu selesai harus lebih besar dari waktu mulai (WITA).',
        fieldErrors: {
          [errorKey]: 'Waktu selesai harus lebih besar dari waktu mulai (WITA).',
        },
      });
    }

    return { startAt, endAt };
  }

  private mapBackofficeItem(
    record: LiveClassWithRelations,
    actor: AuthenticatedUser,
    nowUtc: Date,
  ) {
    const timing = computeLiveClassTiming(record.startAt, record.endAt, nowUtc);
    const isOwner = record.createdById === actor.id;
    const canManage = actor.role === UserRole.ADMIN || isOwner;

    return {
      id: record.id,
      programId: record.programId,
      program: {
        id: record.program.id,
        slug: record.program.slug,
        name: record.program.name,
      },
      title: record.title,
      instructorName: record.instructorName,
      startAt: record.startAt,
      endAt: record.endAt,
      zoomUrl: record.zoomUrl,
      meetingId: record.meetingId,
      passcode: record.passcode,
      ...timing,
      createdById: record.createdById,
      createdByName: record.createdBy.fullName,
      createdByRole: record.createdBy.role,
      isOwner,
      canEdit: canManage,
      canDelete: canManage,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  async findAll(query: ListBackofficeLiveClassesQueryDto, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const baseWhere: Prisma.LiveClassWhereInput = {};

    if (query.programId) {
      baseWhere.programId = query.programId;
    }

    if (query.search?.trim()) {
      const keyword = query.search.trim();
      baseWhere.OR = [
        { title: { contains: keyword } },
        { instructorName: { contains: keyword } },
      ];
    }

    const tab = query.tab ?? 'all';
    const listWhere: Prisma.LiveClassWhereInput = { ...baseWhere };
    let orderBy: Prisma.LiveClassOrderByWithRelationInput[];

    if (tab === 'upcoming') {
      listWhere.endAt = { gte: nowUtc };
      orderBy = [{ startAt: 'asc' }, { createdAt: 'desc' }];
    } else if (tab === 'archived') {
      listWhere.endAt = { lt: nowUtc };
      orderBy = [{ endAt: 'desc' }, { startAt: 'desc' }];
    } else {
      orderBy = [{ startAt: 'asc' }, { createdAt: 'desc' }];
    }

    const [records, upcomingCount, archivedCount] = await Promise.all([
      this.prisma.liveClass.findMany({
        where: listWhere,
        include: LIVE_CLASS_INCLUDE,
        orderBy,
      }),
      this.prisma.liveClass.count({
        where: { ...baseWhere, endAt: { gte: nowUtc } },
      }),
      this.prisma.liveClass.count({
        where: { ...baseWhere, endAt: { lt: nowUtc } },
      }),
    ]);

    return {
      serverTimeWita: formatWitaIso(nowUtc),
      witaDate: toWitaDateString(nowUtc),
      counts: {
        upcoming: upcomingCount,
        archived: archivedCount,
      },
      liveClasses: records.map((record) => this.mapBackofficeItem(record, actor, nowUtc)),
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const record = await this.prisma.liveClass.findUnique({
      where: { id },
      include: LIVE_CLASS_INCLUDE,
    });

    if (!record) {
      throw new NotFoundException({
        errorCode: 'LIVE_CLASS_NOT_FOUND',
        message: 'Jadwal Live Class tidak ditemukan.',
        fieldErrors: {},
      });
    }

    return {
      serverTimeWita: formatWitaIso(nowUtc),
      liveClass: this.mapBackofficeItem(record, actor, nowUtc),
    };
  }

  async create(dto: CreateLiveClassDto, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const title = dto.title.trim();
    const instructorName = dto.instructorName.trim();

    if (title.length < 3) {
      throw new BadRequestException({
        errorCode: 'VALIDATION_ERROR',
        message: 'Judul sesi minimal 3 karakter.',
        fieldErrors: { title: 'Judul sesi minimal 3 karakter.' },
      });
    }

    if (instructorName.length < 2) {
      throw new BadRequestException({
        errorCode: 'VALIDATION_ERROR',
        message: 'Nama pengajar minimal 2 karakter.',
        fieldErrors: { instructorName: 'Nama pengajar minimal 2 karakter.' },
      });
    }

    const validZoomUrl = validateZoomUrl(dto.zoomUrl);
    if (!validZoomUrl) {
      throw new BadRequestException({
        errorCode: 'INVALID_ZOOM_URL',
        message: 'Tautan harus berupa URL Zoom HTTPS yang valid (mis. https://us02web.zoom.us/j/...).',
        fieldErrors: {
          zoomUrl: 'Tautan harus berupa URL Zoom HTTPS yang valid (domain zoom.us).',
        },
      });
    }

    const { startAt, endAt } = this.resolveTimeWindow(dto);

    const program = await this.prisma.program.findUnique({
      where: { id: dto.programId },
      select: { id: true },
    });

    if (!program) {
      throw new BadRequestException({
        errorCode: 'PROGRAM_NOT_FOUND',
        message: 'Program yang dipilih tidak ditemukan.',
        fieldErrors: { programId: 'Program yang dipilih tidak ditemukan.' },
      });
    }

    const created = await this.prisma.liveClass.create({
      data: {
        programId: dto.programId,
        title,
        instructorName,
        startAt,
        endAt,
        zoomUrl: validZoomUrl,
        meetingId: this.normalizeOptionalText(dto.meetingId) ?? null,
        passcode: this.normalizeOptionalText(dto.passcode) ?? null,
        createdById: actor.id,
      },
      include: LIVE_CLASS_INCLUDE,
    });

    return {
      serverTimeWita: formatWitaIso(nowUtc),
      liveClass: this.mapBackofficeItem(created, actor, nowUtc),
    };
  }

  async update(id: string, dto: UpdateLiveClassDto, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const existing = await this.prisma.liveClass.findUnique({
      where: { id },
      include: LIVE_CLASS_INCLUDE,
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'LIVE_CLASS_NOT_FOUND',
        message: 'Jadwal Live Class tidak ditemukan.',
        fieldErrors: {},
      });
    }

    const data: Prisma.LiveClassUncheckedUpdateInput = {};

    if (dto.programId !== undefined) {
      const program = await this.prisma.program.findUnique({
        where: { id: dto.programId },
        select: { id: true },
      });
      if (!program) {
        throw new BadRequestException({
          errorCode: 'PROGRAM_NOT_FOUND',
          message: 'Program yang dipilih tidak ditemukan.',
          fieldErrors: { programId: 'Program yang dipilih tidak ditemukan.' },
        });
      }
      data.programId = dto.programId;
    }

    if (dto.title !== undefined) {
      const title = dto.title.trim();
      if (title.length < 3) {
        throw new BadRequestException({
          errorCode: 'VALIDATION_ERROR',
          message: 'Judul sesi minimal 3 karakter.',
          fieldErrors: { title: 'Judul sesi minimal 3 karakter.' },
        });
      }
      data.title = title;
    }

    if (dto.instructorName !== undefined) {
      const instructorName = dto.instructorName.trim();
      if (instructorName.length < 2) {
        throw new BadRequestException({
          errorCode: 'VALIDATION_ERROR',
          message: 'Nama pengajar minimal 2 karakter.',
          fieldErrors: { instructorName: 'Nama pengajar minimal 2 karakter.' },
        });
      }
      data.instructorName = instructorName;
    }

    if (dto.zoomUrl !== undefined) {
      const validZoomUrl = validateZoomUrl(dto.zoomUrl);
      if (!validZoomUrl) {
        throw new BadRequestException({
          errorCode: 'INVALID_ZOOM_URL',
          message:
            'Tautan harus berupa URL Zoom HTTPS yang valid (mis. https://us02web.zoom.us/j/...).',
          fieldErrors: {
            zoomUrl: 'Tautan harus berupa URL Zoom HTTPS yang valid (domain zoom.us).',
          },
        });
      }
      data.zoomUrl = validZoomUrl;
    }

    const timeFieldsTouched =
      dto.dateWita !== undefined ||
      dto.startTimeWita !== undefined ||
      dto.endTimeWita !== undefined ||
      dto.startAt !== undefined ||
      dto.endAt !== undefined;

    if (timeFieldsTouched) {
      const { startAt, endAt } = this.resolveTimeWindow(dto, {
        startAt: existing.startAt,
        endAt: existing.endAt,
      });
      data.startAt = startAt;
      data.endAt = endAt;
    }

    if (dto.meetingId !== undefined) {
      data.meetingId = this.normalizeOptionalText(dto.meetingId) ?? null;
    }

    if (dto.passcode !== undefined) {
      data.passcode = this.normalizeOptionalText(dto.passcode) ?? null;
    }

    const updated = await this.prisma.liveClass.update({
      where: { id },
      data,
      include: LIVE_CLASS_INCLUDE,
    });

    return {
      serverTimeWita: formatWitaIso(nowUtc),
      liveClass: this.mapBackofficeItem(updated, actor, nowUtc),
    };
  }

  async remove(id: string) {
    const existing = await this.prisma.liveClass.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException({
        errorCode: 'LIVE_CLASS_NOT_FOUND',
        message: 'Jadwal Live Class tidak ditemukan.',
        fieldErrors: {},
      });
    }

    await this.prisma.liveClass.delete({ where: { id } });

    return {
      deletedId: id,
      message: 'Jadwal Live Class berhasil dihapus.',
    };
  }
}
