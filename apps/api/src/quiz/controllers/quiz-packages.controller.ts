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
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CheckOwnership } from '../../auth/decorators/ownership.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OwnershipGuard } from '../../auth/guards/ownership.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import {
  CreateQuizPackageDto,
  ListQuizPackagesQueryDto,
  UpdateQuizPackageDto,
} from '../dto/quiz-package.dto';
import { QuizPackagesService } from '../services/quiz-packages.service';

@Controller('backoffice/quiz-packages')
@UseGuards(JwtAuthGuard, RolesGuard, OwnershipGuard)
@Roles(UserRole.ADMIN, UserRole.TENTOR)
export class QuizPackagesController {
  constructor(private readonly quizPackagesService: QuizPackagesService) {}

  @Get()
  findAll(@Query() query: ListQuizPackagesQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.quizPackagesService.findAll(query, actor);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.quizPackagesService.findOne(id, actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateQuizPackageDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.quizPackagesService.create(dto, actor);
  }

  @Patch(':id')
  @CheckOwnership('quizPackage')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateQuizPackageDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.quizPackagesService.update(id, dto, actor);
  }

  @Delete(':id')
  @CheckOwnership('quizPackage')
  remove(@Param('id') id: string) {
    return this.quizPackagesService.remove(id);
  }
}
