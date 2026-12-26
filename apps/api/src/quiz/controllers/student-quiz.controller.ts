import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { ListStudentQuizzesQueryDto, SaveAttemptAnswersDto } from '../dto/student-quiz.dto';
import { StudentQuizService } from '../services/student-quiz.service';

@Controller('student')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentQuizController {
  constructor(private readonly studentQuizService: StudentQuizService) {}

  @Get('quizzes')
  listPackages(
    @Query() query: ListStudentQuizzesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentQuizService.listPackages(query, actor);
  }

  @Get('quizzes/:id')
  getPackageDetail(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentQuizService.getPackageDetail(id, actor);
  }

  @Post('quizzes/:id/start')
  @HttpCode(HttpStatus.OK)
  startOrResumeQuiz(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentQuizService.startOrResumeQuiz(id, actor);
  }

  @Put('attempts/:id/answers')
  saveAnswers(
    @Param('id') id: string,
    @Body() dto: SaveAttemptAnswersDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.studentQuizService.saveAnswers(id, dto, actor);
  }

  @Post('attempts/:id/submit')
  @HttpCode(HttpStatus.OK)
  submitAttempt(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentQuizService.submitAttempt(id, actor);
  }

  @Get('attempts/history')
  getAttemptHistory(@CurrentUser() actor: AuthenticatedUser) {
    return this.studentQuizService.getAttemptHistory(actor);
  }

  @Get('attempts/:id/result')
  getAttemptResult(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.studentQuizService.getAttemptResult(id, actor);
  }
}
