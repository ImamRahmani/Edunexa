import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QuestionsController } from './controllers/questions.controller';
import { QuizPackagesController } from './controllers/quiz-packages.controller';
import { QuestionsService } from './services/questions.service';
import { QuizPackagesService } from './services/quiz-packages.service';

@Module({
  imports: [AuthModule],
  controllers: [QuestionsController, QuizPackagesController],
  providers: [QuestionsService, QuizPackagesService],
  exports: [QuestionsService, QuizPackagesService],
})
export class QuizModule {}
