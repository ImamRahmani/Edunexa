import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { StudentsController } from './students.controller';
import { StudentsService } from './students.service';
import { TentorsController } from './tentors.controller';
import { TentorsService } from './tentors.service';

@Module({
  controllers: [TentorsController, StudentsController, DashboardController],
  providers: [TentorsService, StudentsService, DashboardService],
  exports: [TentorsService, StudentsService, DashboardService],
})
export class UsersModule {}
