import {
  IsArray,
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

export class CreateOperationalRuleDto {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsString()
  @IsNotEmpty()
  content!: string;

  @IsOptional()
  @IsString()
  example?: string | null;

  @IsOptional()
  @IsString()
  summary?: string | null;

  @IsInt()
  categoryId!: number;

  @IsIn(RULE_MODALITIES)
  modality!: RuleModality;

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
