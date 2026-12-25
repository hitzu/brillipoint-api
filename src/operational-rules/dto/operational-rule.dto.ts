import { Expose, Type } from 'class-transformer';

import type { RuleModality } from '../entities/operational-rule.entity';
import { RuleCategoryDto } from './rule-category.dto';

export class OperationalRuleDto {
  @Expose()
  id!: number;

  @Expose()
  title!: string;

  @Expose()
  content!: string;

  @Expose()
  example!: string | null;

  @Expose()
  summary!: string | null;

  @Expose()
  categoryId!: number;

  @Expose()
  @Type(() => RuleCategoryDto)
  category!: RuleCategoryDto;

  @Expose()
  modality!: RuleModality;

  @Expose()
  active!: boolean;

  @Expose()
  brandIds!: number[];

  @Expose()
  serviceIds!: number[];

  @Expose()
  productIds!: number[];
}
