import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Format alamat email tidak valid.' })
  @MaxLength(191, { message: 'Alamat email maksimal 191 karakter.' })
  email!: string;

  @IsString({ message: 'Kata sandi wajib diisi.' })
  @IsNotEmpty({ message: 'Kata sandi wajib diisi.' })
  @MaxLength(128, { message: 'Kata sandi maksimal 128 karakter.' })
  password!: string;
}
