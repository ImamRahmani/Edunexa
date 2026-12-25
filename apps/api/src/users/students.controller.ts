import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ApproveStudentDto } from './dto/approve-student.dto';
import { ListStudentsQueryDto } from './dto/list-users-query.dto';
import { RejectStudentDto } from './dto/reject-student.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';
import { UpdateStudentProgramsDto } from './dto/update-student-programs.dto';
import { StudentsService } from './students.service';

@Controller('backoffice/students')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get()
  findAll(@Query() query: ListStudentsQueryDto) {
    return this.studentsService.findAll(query);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  approve(@Param('id') id: string, @Body() dto: ApproveStudentDto) {
    return this.studentsService.approve(id, dto);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  reject(@Param('id') id: string, @Body() dto: RejectStudentDto) {
    return this.studentsService.reject(id, dto);
  }

  @Put(':id/programs')
  updatePrograms(@Param('id') id: string, @Body() dto: UpdateStudentProgramsDto) {
    return this.studentsService.updatePrograms(id, dto);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateAccountStatusDto) {
    return this.studentsService.updateStatus(id, dto);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.studentsService.resetPassword(id, dto);
  }
}
