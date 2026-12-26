import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MediaController } from './controllers/media.controller';
import { PdfsController } from './controllers/pdfs.controller';
import { ProgramsController } from './controllers/programs.controller';
import { StudentCatalogController } from './controllers/student-catalog.controller';
import { SubjectsController } from './controllers/subjects.controller';
import { TopicsController } from './controllers/topics.controller';
import { VideosController } from './controllers/videos.controller';
import { MediaService } from './services/media.service';
import { PdfsService } from './services/pdfs.service';
import { ProgramsService } from './services/programs.service';
import { StudentCatalogService } from './services/student-catalog.service';
import { SubjectsService } from './services/subjects.service';
import { TopicsService } from './services/topics.service';
import { VideosService } from './services/videos.service';

@Module({
  imports: [AuthModule],
  controllers: [
    ProgramsController,
    SubjectsController,
    TopicsController,
    VideosController,
    PdfsController,
    StudentCatalogController,
    MediaController,
  ],
  providers: [
    ProgramsService,
    SubjectsService,
    TopicsService,
    VideosService,
    PdfsService,
    StudentCatalogService,
    MediaService,
  ],
  exports: [
    ProgramsService,
    SubjectsService,
    TopicsService,
    VideosService,
    PdfsService,
    StudentCatalogService,
    MediaService,
  ],
})
export class CatalogModule {}
