import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateTentorDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nama lengkap harus berupa teks.' })
  @MinLength(2, { message: 'Nama lengkap minimal terdiri dari 2 karakter.' })
  @MaxLength(150, { message: 'Nama lengkap maksimal 150 karakter.' })
  fullName?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Format alamat email tidak valid.' })
  @MaxLength(191, { message: 'Alamat email maksimal 191 karakter.' })
  email?: string;
}
