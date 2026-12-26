import { Transform } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

export class StudentSubjectsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Parameter programId tidak valid.' })
  programId?: string;
}

export class MediaStreamQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString({ message: 'Parameter download tidak valid.' })
  download?: string;
}
