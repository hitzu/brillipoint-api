import { Expose } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  ValidateIf,
} from 'class-validator';

export class RuleCategoryDto {
  @Expose()
  id!: number;

  @Expose()
  name!: string;

  @Expose()
  active!: boolean;

  @Expose()
  sortOrder!: number;
}

export class ReorderRuleCategoriesDto {
  @IsArray()
  @IsInt({ each: true })
  categoryIds!: number[];
}

export class CreateRuleCategoryDto {
  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class UpdateRuleCategoryDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  name?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;
}
