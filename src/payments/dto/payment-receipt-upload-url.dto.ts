import { Expose } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

export class PaymentReceiptUploadUrlDto {
  @Expose()
  @IsString()
  path!: string;

  @Expose()
  @IsString()
  signedUrl!: string;

  /** Supabase-only; R2 signs the URL itself and returns no token. */
  @Expose()
  @IsOptional()
  @IsString()
  token?: string;
}
