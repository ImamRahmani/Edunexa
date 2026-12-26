import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';

export class CreateProgramDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nama program harus berupa teks.' })
  @IsNotEmpty({ message: 'Nama program wajib diisi.' })
  @MaxLength(100, { message: 'Nama program maksimal 100 karakter.' })
  name!: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || undefined : value,
  )
  @IsString({ message: 'Slug program harus berupa teks.' })
  @MaxLength(60, { message: 'Slug program maksimal 60 karakter.' })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).',
  })
  slug?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Deskripsi program harus berupa teks.' })
  @MaxLength(1000, { message: 'Deskripsi program maksimal 1000 karakter.' })
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}

export class UpdateProgramDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nama program harus berupa teks.' })
  @IsNotEmpty({ message: 'Nama program tidak boleh kosong.' })
  @MaxLength(100, { message: 'Nama program maksimal 100 karakter.' })
  name?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString({ message: 'Slug program harus berupa teks.' })
  @IsNotEmpty({ message: 'Slug program tidak boleh kosong.' })
  @MaxLength(60, { message: 'Slug program maksimal 60 karakter.' })
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).',
  })
  slug?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Deskripsi program harus berupa teks.' })
  @MaxLength(1000, { message: 'Deskripsi program maksimal 1000 karakter.' })
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Urutan tampilan harus berupa bilangan bulat.' })
  @Min(0, { message: 'Urutan tampilan minimal 0.' })
  displayOrder?: number;
}
