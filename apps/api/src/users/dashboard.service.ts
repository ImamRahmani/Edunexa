import { Injectable } from '@nestjs/common';
import { ContentStatus, UserRole, UserStatus } from '@prisma/client';
import { AuthenticatedUser } from '../auth/auth.types';
import { formatWitaIso, toWitaDateString } from '../common/utils/wita-time.util';
import { PrismaService } from '../prisma/prisma.service';

export interface AdminDashboardResponse {
  role: 'ADMIN';
  serverTimeWita: string;
  witaDate: string;
  metrics: {
    pendingStudentsCount: number;
    activeStudentsCount: number;
    publishedMaterialsCount: number;
    upcomingLiveClassesCount: number;
  };
}

export interface TentorDashboardResponse {
  role: 'TENTOR';
  serverTimeWita: string;
  witaDate: string;
  metrics: {
    myMaterialsCount: number;
    myQuestionsCount: number;
    upcomingLiveClassesCount: number;
  };
}

export type BackofficeDashboardResponse = AdminDashboardResponse | TentorDashboardResponse;

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(user: AuthenticatedUser): Promise<BackofficeDashboardResponse> {
    const nowUtc = new Date();
    const serverTimeWita = formatWitaIso(nowUtc);
    const witaDate = toWitaDateString(nowUtc);

    if (user.role === UserRole.ADMIN) {
      const [
        pendingStudentsCount,
        activeStudentsCount,
        publishedVideosCount,
        publishedPdfsCount,
        upcomingLiveClassesCount,
      ] = await Promise.all([
        this.prisma.user.count({
          where: { role: UserRole.STUDENT, status: UserStatus.PENDING },
        }),
        this.prisma.user.count({
          where: { role: UserRole.STUDENT, status: UserStatus.ACTIVE },
        }),
        this.prisma.video.count({
          where: { status: ContentStatus.PUBLISHED },
        }),
        this.prisma.pdfModule.count({
          where: { status: ContentStatus.PUBLISHED },
        }),
        this.prisma.liveClass.count({
          where: { endAt: { gt: nowUtc } },
        }),
      ]);

      return {
        role: 'ADMIN',
        serverTimeWita,
        witaDate,
        metrics: {
          pendingStudentsCount,
          activeStudentsCount,
          publishedMaterialsCount: publishedVideosCount + publishedPdfsCount,
          upcomingLiveClassesCount,
        },
      };
    }

    // NFR-005: Tentor tidak pernah menerima data pribadi maupun statistik Murid
    const [myVideosCount, myPdfsCount, myQuestionsCount, upcomingLiveClassesCount] =
      await Promise.all([
        this.prisma.video.count({ where: { createdById: user.id } }),
        this.prisma.pdfModule.count({ where: { createdById: user.id } }),
        this.prisma.question.count({ where: { createdById: user.id, deletedAt: null } }),
        this.prisma.liveClass.count({ where: { endAt: { gt: nowUtc } } }),
      ]);

    return {
      role: 'TENTOR',
      serverTimeWita,
      witaDate,
      metrics: {
        myMaterialsCount: myVideosCount + myPdfsCount,
        myQuestionsCount,
        upcomingLiveClassesCount,
      },
    };
  }
}
