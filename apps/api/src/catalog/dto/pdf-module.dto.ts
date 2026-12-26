import { ContentStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export interface UploadedFilePayload {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export class CreatePdfModuleDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Bab/Topik wajib dipilih.' })
  @IsNotEmpty({ message: 'Bab/Topik wajib dipilih.' })
  topicId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul modul PDF harus berupa teks.' })
  @IsNotEmpty({ message: 'Judul modul PDF wajib diisi.' })
  @MaxLength(200, { message: 'Judul modul PDF maksimal 200 karakter.' })
  title!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsEnum(ContentStatus, { message: 'Status publikasi harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;

  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}

export class UpdatePdfModuleDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Bab/Topik tidak valid.' })
  @IsNotEmpty({ message: 'Bab/Topik wajib dipilih.' })
  topicId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul modul PDF harus berupa teks.' })
  @IsNotEmpty({ message: 'Judul modul PDF tidak boleh kosong.' })
  @MaxLength(200, { message: 'Judul modul PDF maksimal 200 karakter.' })
  title?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsEnum(ContentStatus, { message: 'Status publikasi harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;

  @IsOptional()
  @Transform(({ value }) => (value === '' || value === null ? undefined : value))
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}
