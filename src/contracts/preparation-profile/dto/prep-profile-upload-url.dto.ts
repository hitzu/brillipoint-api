import { Expose } from 'class-transformer';
import { IsNumber, IsOptional, IsString } from 'class-validator';

export class PrepProfileUploadUrlDto {
  @Expose()
  @IsNumber()
  contractId!: number;

  @Expose()
  @IsString()
  bucket!: string;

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

  @Expose()
  @IsString()
  publicUrl!: string;
}
