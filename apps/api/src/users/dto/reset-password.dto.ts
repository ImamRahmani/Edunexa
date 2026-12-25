import { IsString, MaxLength, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString({ message: 'Kata sandi baru wajib diisi.' })
  @MinLength(8, { message: 'Kata sandi baru minimal terdiri dari 8 karakter.' })
  @MaxLength(128, { message: 'Kata sandi baru maksimal 128 karakter.' })
  newPassword!: string;
}
