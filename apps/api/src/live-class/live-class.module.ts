import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QuizModule } from '../quiz/quiz.module';
import { BackofficeLiveClassController } from './controllers/backoffice-live-class.controller';
import { StudentHomeController } from './controllers/student-home.controller';
import { StudentLiveClassController } from './controllers/student-live-class.controller';
import { BackofficeLiveClassService } from './services/backoffice-live-class.service';
import { StudentHomeService } from './services/student-home.service';
import { StudentLiveClassService } from './services/student-live-class.service';

@Module({
  imports: [AuthModule, QuizModule],
  controllers: [
    BackofficeLiveClassController,
    StudentLiveClassController,
    StudentHomeController,
  ],
  providers: [BackofficeLiveClassService, StudentLiveClassService, StudentHomeService],
  exports: [BackofficeLiveClassService, StudentLiveClassService, StudentHomeService],
})
export class LiveClassModule {}
