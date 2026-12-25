import { UserStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ListStudentsQueryDto {
  @IsOptional()
  @IsEnum(UserStatus, {
    message: 'Filter status tidak valid. Gunakan PENDING, ACTIVE, REJECTED, atau DEACTIVATED.',
  })
  status?: UserStatus;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Kata kunci pencarian harus berupa teks.' })
  @MaxLength(100, { message: 'Kata kunci pencarian maksimal 100 karakter.' })
  search?: string;
}

export class ListTentorsQueryDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'DEACTIVATED'], {
    message: 'Filter status Tentor hanya mendukung ACTIVE atau DEACTIVATED.',
  })
  status?: 'ACTIVE' | 'DEACTIVATED';
}
