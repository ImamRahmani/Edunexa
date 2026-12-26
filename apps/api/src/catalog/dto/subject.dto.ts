import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class ListSubjectsQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'Filter program tidak valid.' })
  programId?: string;
}

export class CreateSubjectDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Program wajib dipilih.' })
  @IsNotEmpty({ message: 'Program wajib dipilih.' })
  programId!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nama mata pelajaran harus berupa teks.' })
  @IsNotEmpty({ message: 'Nama mata pelajaran wajib diisi.' })
  @MaxLength(120, { message: 'Nama mata pelajaran maksimal 120 karakter.' })
  name!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Deskripsi mata pelajaran harus berupa teks.' })
  @MaxLength(1000, { message: 'Deskripsi mata pelajaran maksimal 1000 karakter.' })
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}

export class UpdateSubjectDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Program tidak valid.' })
  @IsNotEmpty({ message: 'Program wajib dipilih.' })
  programId?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nama mata pelajaran harus berupa teks.' })
  @IsNotEmpty({ message: 'Nama mata pelajaran tidak boleh kosong.' })
  @MaxLength(120, { message: 'Nama mata pelajaran maksimal 120 karakter.' })
  name?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Deskripsi mata pelajaran harus berupa teks.' })
  @MaxLength(1000, { message: 'Deskripsi mata pelajaran maksimal 1000 karakter.' })
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}
