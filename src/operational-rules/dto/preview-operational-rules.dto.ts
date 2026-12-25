import { IsArray, IsInt, IsOptional, ValidateIf } from 'class-validator';

export class PreviewOperationalRulesDto {
  @IsOptional()
  @IsInt()
  brandId?: number | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsInt({ each: true })
  serviceIds?: number[];

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsInt({ each: true })
  productIds?: number[];

  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsInt({ each: true })
  serviceRuleIds?: number[];
}
