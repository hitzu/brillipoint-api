import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { ServiceComponentInputDto } from '../../catalog/dto/service-component-input.dto';
import { CONTRACT_TRANSPORT_STATUS } from '../../contracts/types/contract-transport-status.types';
import {
  FOLLOW_UP_REASONS,
  type FollowUpReason,
  LEAD_SOURCES,
  type LeadSource,
} from '../lead-tracking';
import { AdjustmentDto } from './calculate-quote.dto';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const blankToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class QuoteDiscountDto extends AdjustmentDto {
  @IsOptional()
  @IsString()
  label?: string;
}

export class QuoteItemDto {
  // Present for an already offered concept, which keeps its copy.
  @IsOptional()
  @IsInt()
  id?: number;

  @IsOptional()
  @IsInt()
  productId?: number | null;

  @IsOptional()
  @IsInt()
  serviceId?: number | null;

  @IsInt()
  @Min(1)
  @Max(100_000)
  quantity!: number;

  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  unitPrice!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  giftUnits?: number;

  @IsOptional()
  @IsBoolean()
  promotional?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteDiscountDto)
  discounts?: QuoteDiscountDto[];

  // Omit to keep the offered contents, or the service's current ones if new.
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceComponentInputDto)
  components?: ServiceComponentInputDto[] | null;
}

export class QuoteValidityDto {
  // Counted from today; 0 ends today.
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  days?: number;
}

export class QuoteFollowUpDto {
  @IsIn(FOLLOW_UP_REASONS)
  reason!: FollowUpReason;

  @Transform(blankToNull)
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string | null;
}

abstract class QuoteFieldsDto {
  @IsInt()
  brandId!: number;

  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  customerName!: string;

  @Transform(blankToNull)
  @IsOptional()
  @Matches(/^\d{10}$/)
  customerPhone?: string | null;

  @Transform(blankToNull)
  @IsOptional()
  @IsEmail()
  customerEmail?: string | null;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsISO8601({ strict: true })
  eventDate?: string | null;

  @IsOptional()
  @Matches(TIME)
  startTime?: string | null;

  @IsOptional()
  @Matches(TIME)
  endTime?: string | null;

  // Leaving it out keeps the stored transport; a new quote starts pending.
  @IsOptional()
  @IsEnum(CONTRACT_TRANSPORT_STATUS)
  transportStatus?: CONTRACT_TRANSPORT_STATUS | null;

  // Required when quoted, and only accepted then.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  transportAmount?: number | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteDiscountDto)
  discounts?: QuoteDiscountDto[];

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => QuoteItemDto)
  items!: QuoteItemDto[];
}

/** Everything a seller can edit. The validity period is not part of it. */
export class UpdateQuoteDto extends QuoteFieldsDto {
  // Older quotes have none; leaving it out keeps the stored one.
  @IsOptional()
  @IsIn(LEAD_SOURCES)
  leadSource?: LeadSource | null;
}

export class CreateQuoteDto extends QuoteFieldsDto {
  @IsIn(LEAD_SOURCES)
  leadSource!: LeadSource;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  days?: number;
}
