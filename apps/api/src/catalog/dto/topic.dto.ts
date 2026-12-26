import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ListTopicsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Filter program tidak valid.' })
  programId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Filter mata pelajaran tidak valid.' })
  subjectId?: string;
}

export class CreateTopicDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Mata pelajaran wajib dipilih.' })
  @IsNotEmpty({ message: 'Mata pelajaran wajib dipilih.' })
  subjectId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul bab/topik harus berupa teks.' })
  @IsNotEmpty({ message: 'Judul bab/topik wajib diisi.' })
  @MaxLength(180, { message: 'Judul bab/topik maksimal 180 karakter.' })
  title!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Deskripsi bab/topik harus berupa teks.' })
  @MaxLength(1000, { message: 'Deskripsi bab/topik maksimal 1000 karakter.' })
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}

export class UpdateTopicDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Mata pelajaran tidak valid.' })
  @IsNotEmpty({ message: 'Mata pelajaran wajib dipilih.' })
  subjectId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Judul bab/topik harus berupa teks.' })
  @IsNotEmpty({ message: 'Judul bab/topik tidak boleh kosong.' })
  @MaxLength(180, { message: 'Judul bab/topik maksimal 180 karakter.' })
  title?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Deskripsi bab/topik harus berupa teks.' })
  @MaxLength(1000, { message: 'Deskripsi bab/topik maksimal 1000 karakter.' })
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}
