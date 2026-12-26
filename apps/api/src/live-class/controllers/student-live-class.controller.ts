import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { ListStudentLiveClassesQueryDto } from '../dto/live-class.dto';
import { StudentLiveClassService } from '../services/student-live-class.service';

@Controller('student/live-classes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentLiveClassController {
  constructor(private readonly studentLiveClassService: StudentLiveClassService) {}

  @Get()
  listForStudent(
    @Query() query: ListStudentLiveClassesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentLiveClassService.listForStudent(query, actor);
  }
}
