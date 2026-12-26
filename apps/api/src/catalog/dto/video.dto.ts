import { ContentStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ListMaterialsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Filter program tidak valid.' })
  programId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Filter mata pelajaran tidak valid.' })
  subjectId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Filter bab/topik tidak valid.' })
  topicId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsEnum(ContentStatus, { message: 'Status publikasi harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;
}

export class CreateVideoDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Bab/Topik wajib dipilih.' })
  @IsNotEmpty({ message: 'Bab/Topik wajib dipilih.' })
  topicId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul video harus berupa teks.' })
  @IsNotEmpty({ message: 'Judul video wajib diisi.' })
  @MaxLength(200, { message: 'Judul video maksimal 200 karakter.' })
  title!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Tautan YouTube harus berupa teks.' })
  @IsNotEmpty({ message: 'Tautan YouTube wajib diisi.' })
  @MaxLength(500, { message: 'Tautan YouTube maksimal 500 karakter.' })
  youtubeUrl!: string;

  @IsOptional()
  @IsEnum(ContentStatus, { message: 'Status publikasi harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}

export class UpdateVideoDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Bab/Topik tidak valid.' })
  @IsNotEmpty({ message: 'Bab/Topik wajib dipilih.' })
  topicId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul video harus berupa teks.' })
  @IsNotEmpty({ message: 'Judul video tidak boleh kosong.' })
  @MaxLength(200, { message: 'Judul video maksimal 200 karakter.' })
  title?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Tautan YouTube harus berupa teks.' })
  @IsNotEmpty({ message: 'Tautan YouTube tidak boleh kosong.' })
  @MaxLength(500, { message: 'Tautan YouTube maksimal 500 karakter.' })
  youtubeUrl?: string;

  @IsOptional()
  @IsEnum(ContentStatus, { message: 'Status publikasi harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}
