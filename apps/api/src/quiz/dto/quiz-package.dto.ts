import { ContentStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

function toOptionalTrimmedString(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

function toNullableTrimmedString(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function toNullableNumber(value: unknown): unknown {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return Number(trimmed);
  }
  return value;
}

export class ListQuizPackagesQueryDto {
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  programId?: string;

  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsEnum(ContentStatus, { message: 'Filter status harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;

  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  createdBy?: string;

  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  @MaxLength(150)
  search?: string;
}

export class CreateQuizPackageDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Program wajib dipilih.' })
  @IsNotEmpty({ message: 'Program wajib dipilih.' })
  programId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul paket latihan wajib diisi.' })
  @IsNotEmpty({ message: 'Judul paket latihan wajib diisi.' })
  @MaxLength(200, { message: 'Judul paket latihan maksimal 200 karakter.' })
  title!: string;

  @IsOptional()
  @Transform(({ value }) => toNullableTrimmedString(value))
  @IsString({ message: 'Deskripsi paket harus berupa teks.' })
  @MaxLength(2000, { message: 'Deskripsi paket maksimal 2.000 karakter.' })
  description?: string | null;

  @IsOptional()
  @Transform(({ value }) => toNullableNumber(value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsInt({ message: 'Durasi timer harus berupa bilangan bulat dalam menit.' })
  @Min(1, { message: 'Durasi timer minimal 1 menit.' })
  @Max(600, { message: 'Durasi timer maksimal 600 menit.' })
  durationMinutes?: number | null;

  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsEnum(ContentStatus, { message: 'Status paket harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;

  @IsOptional()
  @IsArray({ message: 'Daftar soal harus berupa array ID soal.' })
  @ArrayMaxSize(200, { message: 'Maksimal 200 butir soal dalam satu paket latihan.' })
  @IsString({ each: true, message: 'Setiap ID soal harus berupa teks.' })
  questionIds?: string[];
}

export class UpdateQuizPackageDto {
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString({ message: 'Program tidak valid.' })
  @IsNotEmpty({ message: 'Program wajib dipilih.' })
  programId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul paket latihan harus berupa teks.' })
  @IsNotEmpty({ message: 'Judul paket latihan tidak boleh kosong.' })
  @MaxLength(200, { message: 'Judul paket latihan maksimal 200 karakter.' })
  title?: string;

  @IsOptional()
  @Transform(({ value }) => toNullableTrimmedString(value))
  @IsString({ message: 'Deskripsi paket harus berupa teks.' })
  @MaxLength(2000, { message: 'Deskripsi paket maksimal 2.000 karakter.' })
  description?: string | null;

  @IsOptional()
  @Transform(({ value }) => toNullableNumber(value))
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsInt({ message: 'Durasi timer harus berupa bilangan bulat dalam menit.' })
  @Min(1, { message: 'Durasi timer minimal 1 menit.' })
  @Max(600, { message: 'Durasi timer maksimal 600 menit.' })
  durationMinutes?: number | null;

  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsEnum(ContentStatus, { message: 'Status paket harus DRAFT atau PUBLISHED.' })
  status?: ContentStatus;

  @IsOptional()
  @IsArray({ message: 'Daftar soal harus berupa array ID soal.' })
  @ArrayMaxSize(200, { message: 'Maksimal 200 butir soal dalam satu paket latihan.' })
  @IsString({ each: true, message: 'Setiap ID soal harus berupa teks.' })
  questionIds?: string[];
}
