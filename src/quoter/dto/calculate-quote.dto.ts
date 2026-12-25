import { Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import type { AdjustmentType } from '../calculate-quote';

const MAX_QUANTITY = 100_000;
const MAX_MONEY = 1_000_000_000;

export class AdjustmentDto {
  @IsIn(['percent', 'amount'])
  type!: AdjustmentType;

  @IsNumber()
  @Min(0)
  @Max(MAX_MONEY)
  value!: number;
}

export class QuoteLineDto {
  @IsInt()
  @Min(1)
  @Max(MAX_QUANTITY)
  quantity!: number;

  // null means the price is still to be captured; omitting it is an error.
  @ValidateIf((_, value) => value !== null)
  @IsNumber()
  @Min(0)
  @Max(MAX_MONEY)
  unitPrice!: number | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(MAX_QUANTITY)
  giftUnits?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdjustmentDto)
  discounts?: AdjustmentDto[];
}

export class CalculateQuoteDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteLineDto)
  lines!: QuoteLineDto[];

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AdjustmentDto)
  discounts?: AdjustmentDto[];
}
