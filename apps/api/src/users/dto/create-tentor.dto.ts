import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateTentorDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Nama lengkap harus berupa teks.' })
  @IsNotEmpty({ message: 'Nama lengkap wajib diisi.' })
  @MinLength(2, { message: 'Nama lengkap minimal terdiri dari 2 karakter.' })
  @MaxLength(150, { message: 'Nama lengkap maksimal 150 karakter.' })
  fullName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Format alamat email tidak valid.' })
  @MaxLength(191, { message: 'Alamat email maksimal 191 karakter.' })
  email!: string;

  @IsString({ message: 'Kata sandi wajib diisi.' })
  @MinLength(8, { message: 'Kata sandi minimal terdiri dari 8 karakter.' })
  @MaxLength(128, { message: 'Kata sandi maksimal 128 karakter.' })
  password!: string;
}
