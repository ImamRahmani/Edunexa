import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class RejectStudentDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Alasan penolakan harus berupa teks.' })
  @IsNotEmpty({ message: 'Alasan penolakan wajib diisi.' })
  @MinLength(5, { message: 'Alasan penolakan minimal terdiri dari 5 karakter.' })
  @MaxLength(1000, { message: 'Alasan penolakan maksimal 1000 karakter.' })
  reason!: string;
}
