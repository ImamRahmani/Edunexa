import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { StudentSubjectsQueryDto } from '../dto/student-catalog.dto';
import { StudentCatalogService } from '../services/student-catalog.service';

@Controller('student/catalog')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentCatalogController {
  constructor(private readonly studentCatalogService: StudentCatalogService) {}

  @Get('subjects')
  getSubjects(
    @Query() query: StudentSubjectsQueryDto,
    @CurrentUser() student: AuthenticatedUser,
  ) {
    return this.studentCatalogService.getSubjects(student.id, query.programId);
  }

  @Get('topics/:subjectId')
  getTopicsBySubject(
    @Param('subjectId') subjectId: string,
    @CurrentUser() student: AuthenticatedUser,
  ) {
    return this.studentCatalogService.getTopicsBySubject(student.id, subjectId);
  }

  @Get('topics/:topicId/materials')
  getTopicMaterials(
    @Param('topicId') topicId: string,
    @CurrentUser() student: AuthenticatedUser,
  ) {
    return this.studentCatalogService.getTopicMaterials(student.id, topicId);
  }
}
