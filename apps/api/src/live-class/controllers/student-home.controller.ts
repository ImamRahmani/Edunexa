import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { StudentHomeService } from '../services/student-home.service';

@Controller('student/home')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentHomeController {
  constructor(private readonly studentHomeService: StudentHomeService) {}

  @Get()
  getHomeSummary(@CurrentUser() actor: AuthenticatedUser) {
    return this.studentHomeService.getHomeSummary(actor);
  }
}
