import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { formatWitaIso, toWitaDateString } from '../../common/utils/wita-time.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ListStudentLiveClassesQueryDto } from '../dto/live-class.dto';
import { computeLiveClassTiming, LiveClassStatus } from '../utils/live-class.util';

const STUDENT_LIVE_CLASS_INCLUDE = {
  program: {
    select: { id: true, slug: true, name: true, displayOrder: true },
  },
} satisfies Prisma.LiveClassInclude;

type StudentLiveClassRecord = Prisma.LiveClassGetPayload<{
  include: typeof STUDENT_LIVE_CLASS_INCLUDE;
}>;

export interface StudentLiveClassItem {
  id: string;
  programId: string;
  programName: string;
  title: string;
  instructorName: string;
  startAt: Date;
  endAt: Date;
  startAtWita: string;
  endAtWita: string;
  dateWita: string;
  dateDisplayWita: string;
  startTimeWita: string;
  endTimeWita: string;
  timeRangeWita: string;
  scheduleDisplayWita: string;
  status: LiveClassStatus;
  statusLabel: string;
  canJoin: boolean;
  disabledReason: string | null;
  joinOpensAt: Date;
  joinOpensAtWita: string;
  zoomUrl: string | null;
  meetingId: string | null;
  passcode: string | null;
}

@Injectable()
export class StudentLiveClassService {
  constructor(private readonly prisma: PrismaService) {}

  mapStudentItem(record: StudentLiveClassRecord, nowUtc: Date): StudentLiveClassItem {
    const timing = computeLiveClassTiming(record.startAt, record.endAt, nowUtc);
    return {
      id: record.id,
      programId: record.programId,
      programName: record.program.name,
      title: record.title,
      instructorName: record.instructorName,
      startAt: record.startAt,
      endAt: record.endAt,
      startAtWita: timing.startAtWita,
      endAtWita: timing.endAtWita,
      dateWita: timing.dateWita,
      dateDisplayWita: timing.dateDisplayWita,
      startTimeWita: timing.startTimeWita,
      endTimeWita: timing.endTimeWita,
      timeRangeWita: timing.timeRangeWita,
      scheduleDisplayWita: timing.scheduleDisplayWita,
      status: timing.status,
      statusLabel: timing.statusLabel,
      canJoin: timing.canJoin,
      disabledReason: timing.disabledReason,
      joinOpensAt: timing.joinOpensAt,
      joinOpensAtWita: timing.joinOpensAtWita,
      // BR-009 & AC-019: Tautan Zoom hanya diberikan ketika sudah masuk jendela H-15 mnt s.d. selesai
      zoomUrl: timing.canJoin ? record.zoomUrl : null,
      meetingId: timing.status === 'ARCHIVED' ? null : record.meetingId,
      passcode: timing.status === 'ARCHIVED' ? null : record.passcode,
    };
  }

  async listForStudent(query: ListStudentLiveClassesQueryDto, actor: AuthenticatedUser) {
    const nowUtc = new Date();
    const memberships = await this.prisma.studentProgram.findMany({
      where: { userId: actor.id },
      select: { programId: true },
    });
    const activeProgramIds = memberships.map((m) => m.programId);

    if (query.programId && !activeProgramIds.includes(query.programId)) {
      throw new ForbiddenException({
        errorCode: 'PROGRAM_ACCESS_DENIED',
        message: 'Anda tidak memiliki akses ke Program tersebut.',
        fieldErrors: {},
      });
    }

    const targetProgramIds = query.programId ? [query.programId] : activeProgramIds;
    const serverTimeWita = formatWitaIso(nowUtc);
    const witaDate = toWitaDateString(nowUtc);

    if (targetProgramIds.length === 0) {
      return {
        serverTimeWita,
        witaDate,
        upcoming: [] as StudentLiveClassItem[],
        archived: [] as StudentLiveClassItem[],
      };
    }

    const [upcomingRecords, archivedRecords] = await Promise.all([
      this.prisma.liveClass.findMany({
        where: {
          programId: { in: targetProgramIds },
          endAt: { gte: nowUtc },
        },
        include: STUDENT_LIVE_CLASS_INCLUDE,
        orderBy: [{ startAt: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.liveClass.findMany({
        where: {
          programId: { in: targetProgramIds },
          endAt: { lt: nowUtc },
        },
        include: STUDENT_LIVE_CLASS_INCLUDE,
        orderBy: [{ endAt: 'desc' }, { startAt: 'desc' }],
      }),
    ]);

    return {
      serverTimeWita,
      witaDate,
      upcoming: upcomingRecords.map((record) => this.mapStudentItem(record, nowUtc)),
      archived: archivedRecords.map((record) => this.mapStudentItem(record, nowUtc)),
    };
  }
}
