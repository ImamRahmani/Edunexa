import { IsIn } from 'class-validator';

export class UpdateAccountStatusDto {
  @IsIn(['ACTIVE', 'DEACTIVATED'], {
    message: 'Status akun hanya dapat diubah menjadi ACTIVE atau DEACTIVATED.',
  })
  status!: 'ACTIVE' | 'DEACTIVATED';
}
