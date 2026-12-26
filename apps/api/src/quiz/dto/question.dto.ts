import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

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

function toOptionalBoolean(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  return value;
}

export class ListQuestionsQueryDto {
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  programId?: string;

  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  subjectId?: string;

  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString()
  topicId?: string;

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

export class CreateQuestionDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Bab/Topik wajib dipilih.' })
  @IsNotEmpty({ message: 'Bab/Topik wajib dipilih.' })
  topicId!: string;

  @IsOptional()
  @Transform(({ value }) => toNullableTrimmedString(value))
  @IsString({ message: 'Teks bacaan harus berupa teks.' })
  @MaxLength(20000, { message: 'Teks bacaan maksimal 20.000 karakter.' })
  passageText?: string | null;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Teks pertanyaan wajib diisi.' })
  @IsNotEmpty({ message: 'Teks pertanyaan wajib diisi.' })
  @MaxLength(5000, { message: 'Teks pertanyaan maksimal 5.000 karakter.' })
  questionText!: string;

  // Divalidasi menyeluruh oleh parseAndValidateQuestionOptions (mendukung JSON string multipart & array JSON)
  @IsNotEmpty({ message: 'Opsi jawaban wajib diisi (4 atau 5 pilihan).' })
  options!: unknown;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString({ message: 'Kunci jawaban benar wajib dipilih.' })
  @IsNotEmpty({ message: 'Kunci jawaban benar wajib dipilih.' })
  correctOption!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Teks pembahasan wajib diisi.' })
  @IsNotEmpty({ message: 'Teks pembahasan langkah demi langkah wajib diisi.' })
  @MaxLength(10000, { message: 'Teks pembahasan maksimal 10.000 karakter.' })
  explanationText!: string;
}

export class UpdateQuestionDto {
  @IsOptional()
  @Transform(({ value }) => toOptionalTrimmedString(value))
  @IsString({ message: 'Bab/Topik tidak valid.' })
  @IsNotEmpty({ message: 'Bab/Topik wajib dipilih.' })
  topicId?: string;

  @IsOptional()
  @Transform(({ value }) => toNullableTrimmedString(value))
  @IsString({ message: 'Teks bacaan harus berupa teks.' })
  @MaxLength(20000, { message: 'Teks bacaan maksimal 20.000 karakter.' })
  passageText?: string | null;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Teks pertanyaan harus berupa teks.' })
  @IsNotEmpty({ message: 'Teks pertanyaan tidak boleh kosong.' })
  @MaxLength(5000, { message: 'Teks pertanyaan maksimal 5.000 karakter.' })
  questionText?: string;

  @IsOptional()
  options?: unknown;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() || undefined : value,
  )
  @IsString({ message: 'Kunci jawaban tidak valid.' })
  @IsNotEmpty({ message: 'Kunci jawaban wajib dipilih.' })
  correctOption?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Teks pembahasan harus berupa teks.' })
  @IsNotEmpty({ message: 'Teks pembahasan tidak boleh kosong.' })
  @MaxLength(10000, { message: 'Teks pembahasan maksimal 10.000 karakter.' })
  explanationText?: string;

  @IsOptional()
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean({ message: 'Penanda hapus gambar soal harus berupa boolean.' })
  removeQuestionImage?: boolean;

  @IsOptional()
  @Transform(({ value }) => toOptionalBoolean(value))
  @IsBoolean({ message: 'Penanda hapus gambar pembahasan harus berupa boolean.' })
  removeExplanationImage?: boolean;
}
