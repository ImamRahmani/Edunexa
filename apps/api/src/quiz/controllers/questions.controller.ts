import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CheckOwnership } from '../../auth/decorators/ownership.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OwnershipGuard } from '../../auth/guards/ownership.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import {
  CreateQuestionDto,
  ListQuestionsQueryDto,
  UpdateQuestionDto,
} from '../dto/question.dto';
import { QuestionsService, QuestionUploadedFiles } from '../services/questions.service';

// Batas Multer 5 MB agar file gambar 2–5 MB (mis. 2.5 MB pada AC-024) melewati Multer
// lalu divalidasi tepat <= 2 MB di service dan mengembalikan 400 FILE_TOO_LARGE + fieldErrors.
const IMAGE_MULTER_OPTIONS = {
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
};

const QUESTION_FILE_FIELDS = [
  { name: 'questionImage', maxCount: 1 },
  { name: 'explanationImage', maxCount: 1 },
];

@Controller('backoffice/questions')
@UseGuards(JwtAuthGuard, RolesGuard, OwnershipGuard)
@Roles(UserRole.ADMIN, UserRole.TENTOR)
export class QuestionsController {
  constructor(private readonly questionsService: QuestionsService) {}

  @Get()
  findAll(@Query() query: ListQuestionsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.questionsService.findAll(query, actor);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.questionsService.findOne(id, actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileFieldsInterceptor(QUESTION_FILE_FIELDS, IMAGE_MULTER_OPTIONS))
  create(
    @Body() dto: CreateQuestionDto,
    @UploadedFiles() files: QuestionUploadedFiles | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.create(dto, files, actor);
  }

  @Patch(':id')
  @CheckOwnership('question')
  @UseInterceptors(FileFieldsInterceptor(QUESTION_FILE_FIELDS, IMAGE_MULTER_OPTIONS))
  update(
    @Param('id') id: string,
    @Body() dto: UpdateQuestionDto,
    @UploadedFiles() files: QuestionUploadedFiles | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.questionsService.update(id, dto, files, actor);
  }

  @Delete(':id')
  @CheckOwnership('question')
  remove(@Param('id') id: string) {
    return this.questionsService.remove(id);
  }
}
