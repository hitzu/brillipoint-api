import { Expose } from 'class-transformer';
import { IsDate, IsNumber, IsString } from 'class-validator';

import { ResolveMediaUrl } from '../../common/storage/catalog-media-url';

export class BrandDto {
  @Expose()
  @IsNumber()
  id!: number;

  @Expose()
  @IsString()
  name!: string;

  @Expose()
  @ResolveMediaUrl('logoPath')
  @IsString()
  logoUrl: string | null;

  @Expose()
  @IsString()
  phoneNumber: string | null;

  @Expose()
  @IsString()
  email: string | null;

  @Expose()
  expoMonthlyRiskEnabled!: boolean;

  @Expose()
  minAmountHoldSlot: number | null = null;

  @IsDate()
  @Expose()
  createdAt!: Date;

  @IsDate()
  @Expose()
  updatedAt!: Date;

  @IsDate()
  @Expose()
  deletedAt!: Date | null;
}
