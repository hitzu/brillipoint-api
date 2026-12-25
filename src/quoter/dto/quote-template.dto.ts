import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { ServiceComponentInputDto } from '../../catalog/dto/service-component-input.dto';

export class QuoteTemplateItemDto {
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

  // Only for customized service contents; omit it to follow the catalog.
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceComponentInputDto)
  components?: ServiceComponentInputDto[] | null;
}

export class CreateQuoteTemplateDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteTemplateItemDto)
  items!: QuoteTemplateItemDto[];

  @IsOptional()
  @IsInt()
  expoPromotionId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  expoGiftUnits?: number | null;
}

export class UpdateQuoteTemplateDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuoteTemplateItemDto)
  items?: QuoteTemplateItemDto[];

  @IsOptional()
  @IsInt()
  expoPromotionId?: number | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  expoGiftUnits?: number | null;
}
