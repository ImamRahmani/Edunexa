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
import { CreateTopicDto, ListTopicsQueryDto, UpdateTopicDto } from '../dto/topic.dto';
import { TopicsService } from '../services/topics.service';

@Controller('backoffice/topics')
@UseGuards(JwtAuthGuard, RolesGuard, OwnershipGuard)
@Roles(UserRole.ADMIN, UserRole.TENTOR)
export class TopicsController {
  constructor(private readonly topicsService: TopicsService) {}

  @Get()
  findAll(@Query() query: ListTopicsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.topicsService.findAll(query, actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateTopicDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.topicsService.create(dto, actor);
  }

  @Patch(':id')
  @CheckOwnership('topic')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTopicDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.topicsService.update(id, dto, actor);
  }

  @Delete(':id')
  @CheckOwnership('topic')
  remove(@Param('id') id: string) {
    return this.topicsService.remove(id);
  }
}
