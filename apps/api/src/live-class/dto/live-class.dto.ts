import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class ListBackofficeLiveClassesQueryDto {
  @IsOptional()
  @IsIn(['upcoming', 'archived', 'all'], {
    message: 'Filter tab harus berupa upcoming, archived, atau all.',
  })
  tab?: 'upcoming' | 'archived' | 'all';

  @IsOptional()
  @IsString()
  programId?: string;

  @IsOptional()
  @IsString()
  search?: string;
}

export class ListStudentLiveClassesQueryDto {
  @IsOptional()
  @IsString()
  programId?: string;
}

export class CreateLiveClassDto {
  @IsString({ message: 'Program wajib dipilih.' })
  @MinLength(1, { message: 'Program wajib dipilih.' })
  programId!: string;

  @IsString({ message: 'Judul sesi wajib diisi.' })
  @MinLength(3, { message: 'Judul sesi minimal 3 karakter.' })
  @MaxLength(200, { message: 'Judul sesi maksimal 200 karakter.' })
  title!: string;

  @IsString({ message: 'Nama pengajar wajib diisi.' })
  @MinLength(2, { message: 'Nama pengajar minimal 2 karakter.' })
  @MaxLength(150, { message: 'Nama pengajar maksimal 150 karakter.' })
  instructorName!: string;

  @IsOptional()
  @IsString({ message: 'Tanggal jadwal (WITA) harus berupa teks YYYY-MM-DD.' })
  dateWita?: string;

  @IsOptional()
  @IsString({ message: 'Jam mulai (WITA) harus berupa teks HH:mm.' })
  startTimeWita?: string;

  @IsOptional()
  @IsString({ message: 'Jam selesai (WITA) harus berupa teks HH:mm.' })
  endTimeWita?: string;

  @IsOptional()
  @IsString({ message: 'Waktu mulai tidak valid.' })
  startAt?: string;

  @IsOptional()
  @IsString({ message: 'Waktu selesai tidak valid.' })
  endAt?: string;

  @IsString({ message: 'Tautan URL Zoom wajib diisi.' })
  @MaxLength(500, { message: 'Tautan URL Zoom maksimal 500 karakter.' })
  zoomUrl!: string;

  @IsOptional()
  @IsString({ message: 'Meeting ID harus berupa teks.' })
  @MaxLength(60, { message: 'Meeting ID maksimal 60 karakter.' })
  meetingId?: string | null;

  @IsOptional()
  @IsString({ message: 'Passcode harus berupa teks.' })
  @MaxLength(60, { message: 'Passcode maksimal 60 karakter.' })
  passcode?: string | null;
}

export class UpdateLiveClassDto {
  @IsOptional()
  @IsString({ message: 'Program tidak valid.' })
  @MinLength(1, { message: 'Program wajib dipilih.' })
  programId?: string;

  @IsOptional()
  @IsString({ message: 'Judul sesi wajib diisi.' })
  @MinLength(3, { message: 'Judul sesi minimal 3 karakter.' })
  @MaxLength(200, { message: 'Judul sesi maksimal 200 karakter.' })
  title?: string;

  @IsOptional()
  @IsString({ message: 'Nama pengajar wajib diisi.' })
  @MinLength(2, { message: 'Nama pengajar minimal 2 karakter.' })
  @MaxLength(150, { message: 'Nama pengajar maksimal 150 karakter.' })
  instructorName?: string;

  @IsOptional()
  @IsString({ message: 'Tanggal jadwal (WITA) harus berupa teks YYYY-MM-DD.' })
  dateWita?: string;

  @IsOptional()
  @IsString({ message: 'Jam mulai (WITA) harus berupa teks HH:mm.' })
  startTimeWita?: string;

  @IsOptional()
  @IsString({ message: 'Jam selesai (WITA) harus berupa teks HH:mm.' })
  endTimeWita?: string;

  @IsOptional()
  @IsString({ message: 'Waktu mulai tidak valid.' })
  startAt?: string;

  @IsOptional()
  @IsString({ message: 'Waktu selesai tidak valid.' })
  endAt?: string;

  @IsOptional()
  @IsString({ message: 'Tautan URL Zoom wajib diisi.' })
  @MaxLength(500, { message: 'Tautan URL Zoom maksimal 500 karakter.' })
  zoomUrl?: string;

  @IsOptional()
  @IsString({ message: 'Meeting ID harus berupa teks.' })
  @MaxLength(60, { message: 'Meeting ID maksimal 60 karakter.' })
  meetingId?: string | null;

  @IsOptional()
  @IsString({ message: 'Passcode harus berupa teks.' })
  @MaxLength(60, { message: 'Passcode maksimal 60 karakter.' })
  passcode?: string | null;
}
