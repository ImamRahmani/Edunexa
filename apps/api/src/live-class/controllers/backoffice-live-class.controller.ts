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
  CreateLiveClassDto,
  ListBackofficeLiveClassesQueryDto,
  UpdateLiveClassDto,
} from '../dto/live-class.dto';
import { BackofficeLiveClassService } from '../services/backoffice-live-class.service';

@Controller('backoffice/live-classes')
@UseGuards(JwtAuthGuard, RolesGuard, OwnershipGuard)
@Roles(UserRole.ADMIN, UserRole.TENTOR)
export class BackofficeLiveClassController {
  constructor(private readonly liveClassService: BackofficeLiveClassService) {}

  @Get()
  findAll(
    @Query() query: ListBackofficeLiveClassesQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.liveClassService.findAll(query, actor);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.liveClassService.findOne(id, actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateLiveClassDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.liveClassService.create(dto, actor);
  }

  @Patch(':id')
  @CheckOwnership('liveClass')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateLiveClassDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.liveClassService.update(id, dto, actor);
  }

  @Delete(':id')
  @CheckOwnership('liveClass')
  remove(@Param('id') id: string) {
    return this.liveClassService.remove(id);
  }
}
