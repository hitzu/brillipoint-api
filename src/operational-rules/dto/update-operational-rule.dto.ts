import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  ValidateIf,
} from 'class-validator';

import {
  RULE_MODALITIES,
  type RuleModality,
} from '../entities/operational-rule.entity';

export class UpdateOperationalRuleDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  title?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  content?: string;

  @IsOptional()
  @IsString()
  example?: string | null;

  @IsOptional()
  @IsString()
  summary?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  categoryId?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(RULE_MODALITIES)
  modality?: RuleModality;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsInt({ each: true })
  brandIds?: number[];

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsInt({ each: true })
  serviceIds?: number[];

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsInt({ each: true })
  productIds?: number[];
}
