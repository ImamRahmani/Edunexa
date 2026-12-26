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
import { CreateVideoDto, ListMaterialsQueryDto, UpdateVideoDto } from '../dto/video.dto';
import { VideosService } from '../services/videos.service';

@Controller('backoffice/videos')
@UseGuards(JwtAuthGuard, RolesGuard, OwnershipGuard)
@Roles(UserRole.ADMIN, UserRole.TENTOR)
export class VideosController {
  constructor(private readonly videosService: VideosService) {}

  @Get()
  findAll(@Query() query: ListMaterialsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.videosService.findAll(query, actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateVideoDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.videosService.create(dto, actor);
  }

  @Patch(':id')
  @CheckOwnership('video')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateVideoDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.videosService.update(id, dto, actor);
  }

  @Delete(':id')
  @CheckOwnership('video')
  remove(@Param('id') id: string) {
    return this.videosService.remove(id);
  }
}
