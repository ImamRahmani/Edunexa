import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { QuestionsController } from './controllers/questions.controller';
import { QuizPackagesController } from './controllers/quiz-packages.controller';
import { StudentQuizController } from './controllers/student-quiz.controller';
import { QuestionsService } from './services/questions.service';
import { QuizPackagesService } from './services/quiz-packages.service';
import { StudentQuizService } from './services/student-quiz.service';

@Module({
  imports: [AuthModule],
  controllers: [QuestionsController, QuizPackagesController, StudentQuizController],
  providers: [QuestionsService, QuizPackagesService, StudentQuizService],
  exports: [QuestionsService, QuizPackagesService, StudentQuizService],
})
export class QuizModule {}
