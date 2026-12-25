import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  ValidateIf,
} from 'class-validator';

import type { QuoterPromotionType } from '../entities/quoter-promotion.entity';

export class CreateQuoterPromotionDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsIn(['percent', 'amount', 'gift'])
  type!: QuoterPromotionType;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Max(1_000_000_000)
  value?: number | null;

  @IsOptional()
  @IsInt()
  giftProductId?: number | null;

  @IsOptional()
  @IsInt()
  giftServiceId?: number | null;
}

export class UpdateQuoterPromotionDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;

  // With a type the benefit is replaced; without it, the sent fields edit it.
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(['percent', 'amount', 'gift'])
  type?: QuoterPromotionType;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Max(1_000_000_000)
  value?: number | null;

  @IsOptional()
  @IsInt()
  giftProductId?: number | null;

  @IsOptional()
  @IsInt()
  giftServiceId?: number | null;
}
