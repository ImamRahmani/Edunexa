import {
  Controller,
  Get,
  Param,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { AuthenticatedUser } from '../../auth/auth.types';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { MediaStreamQueryDto } from '../dto/student-catalog.dto';
import { MediaService } from '../services/media.service';

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Get('pdfs/:id/stream')
  async streamPdf(
    @Param('id') id: string,
    @Query() query: MediaStreamQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const asDownload = query.download === 'true' || query.download === '1';
    const payload = await this.mediaService.getPdfStream(id, actor, asDownload);

    res.setHeader('Content-Type', payload.mimeType);
    res.setHeader('Content-Disposition', payload.contentDisposition);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (payload.contentLength !== undefined) {
      res.setHeader('Content-Length', String(payload.contentLength));
    }

    return new StreamableFile(payload.stream);
  }

  @Get('images/:key')
  async streamImage(
    @Param('key') key: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const payload = await this.mediaService.getImageStream(key, actor);

    res.setHeader('Content-Type', payload.mimeType);
    res.setHeader('Content-Disposition', payload.contentDisposition);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    return new StreamableFile(payload.stream);
  }
}
