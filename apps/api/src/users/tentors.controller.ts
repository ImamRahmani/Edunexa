import {
  Body,
  Controller,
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
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateTentorDto } from './dto/create-tentor.dto';
import { ListTentorsQueryDto } from './dto/list-users-query.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { UpdateAccountStatusDto } from './dto/update-account-status.dto';
import { UpdateTentorDto } from './dto/update-tentor.dto';
import { TentorsService } from './tentors.service';

@Controller('backoffice/tentors')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class TentorsController {
  constructor(private readonly tentorsService: TentorsService) {}

  @Get()
  findAll(@Query() query: ListTentorsQueryDto) {
    return this.tentorsService.findAll(query);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Body() dto: CreateTentorDto) {
    return this.tentorsService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateTentorDto) {
    return this.tentorsService.update(id, dto);
  }

  @Patch(':id/status')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateAccountStatusDto) {
    return this.tentorsService.updateStatus(id, dto);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Param('id') id: string, @Body() dto: ResetPasswordDto) {
    return this.tentorsService.resetPassword(id, dto);
  }
}
