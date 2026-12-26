import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ALLOWED_OPTION_LABELS } from '../utils/question-options.util';

export class ListStudentQuizzesQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  programId?: string;
}

export class AnswerItemDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'ID soal wajib diisi.' })
  @IsNotEmpty({ message: 'ID soal wajib diisi.' })
  questionId!: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === null || value === undefined || value === '') return null;
    return typeof value === 'string' ? value.trim().toUpperCase() : value;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsIn([...ALLOWED_OPTION_LABELS], {
    message: 'Pilihan jawaban harus salah satu dari A, B, C, D, atau E.',
  })
  selectedOption!: string | null;
}

/**
 * Mendukung auto-save tunggal ({ questionId, selectedOption })
 * maupun sinkronisasi batch antrean luring ({ answers: [...] }).
 */
export class SaveAttemptAnswersDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString({ message: 'ID soal tidak valid.' })
  questionId?: string;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === null || value === undefined || value === '') return null;
    return typeof value === 'string' ? value.trim().toUpperCase() : value;
  })
  @ValidateIf((_, value) => value !== null && value !== undefined)
  @IsIn([...ALLOWED_OPTION_LABELS], {
    message: 'Pilihan jawaban harus salah satu dari A, B, C, D, atau E.',
  })
  selectedOption?: string | null;

  @IsOptional()
  @IsArray({ message: 'Daftar jawaban harus berupa array.' })
  @ArrayMaxSize(200, { message: 'Maksimal 200 jawaban dalam satu permintaan.' })
  @ValidateNested({ each: true })
  @Type(() => AnswerItemDto)
  answers?: AnswerItemDto[];
}
