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
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { CheckOwnership } from '../../auth/decorators/ownership.decorator';
import { Roles } from '../../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OwnershipGuard } from '../../auth/guards/ownership.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import {
  CreatePdfModuleDto,
  UpdatePdfModuleDto,
  UploadedFilePayload,
} from '../dto/pdf-module.dto';
import { ListMaterialsQueryDto } from '../dto/video.dto';
import { PdfsService } from '../services/pdfs.service';

// Batas Multer 15 MB (selaras Caddy); file 10–15 MB divalidasi tepat <= 10 MB di service
// sehingga mengembalikan 400 FILE_TOO_LARGE + fieldErrors.file berbahasa Indonesia baku.
const PDF_MULTER_OPTIONS = {
  limits: {
    fileSize: 15 * 1024 * 1024,
  },
};

@Controller('backoffice/pdfs')
@UseGuards(JwtAuthGuard, RolesGuard, OwnershipGuard)
@Roles(UserRole.ADMIN, UserRole.TENTOR)
export class PdfsController {
  constructor(private readonly pdfsService: PdfsService) {}

  @Get()
  findAll(@Query() query: ListMaterialsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.pdfsService.findAll(query, actor);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file', PDF_MULTER_OPTIONS))
  create(
    @Body() dto: CreatePdfModuleDto,
    @UploadedFile() file: UploadedFilePayload | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.pdfsService.create(dto, file, actor);
  }

  @Patch(':id')
  @CheckOwnership('pdfModule')
  @UseInterceptors(FileInterceptor('file', PDF_MULTER_OPTIONS))
  update(
    @Param('id') id: string,
    @Body() dto: UpdatePdfModuleDto,
    @UploadedFile() file: UploadedFilePayload | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.pdfsService.update(id, dto, file, actor);
  }

  @Delete(':id')
  @CheckOwnership('pdfModule')
  remove(@Param('id') id: string) {
    return this.pdfsService.remove(id);
  }
}
