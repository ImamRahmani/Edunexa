import { ArrayMinSize, ArrayUnique, IsArray, IsUUID } from 'class-validator';

export class ApproveStudentDto {
  @IsArray({ message: 'Daftar Program aktif harus berupa array.' })
  @ArrayMinSize(1, { message: 'Pilih minimal 1 Program aktif untuk menyetujui akun Murid.' })
  @ArrayUnique({ message: 'Daftar Program tidak boleh mengandung duplikat.' })
  @IsUUID(undefined, { each: true, message: 'Setiap ID Program harus berupa UUID yang valid.' })
  programIds!: string[];
}
