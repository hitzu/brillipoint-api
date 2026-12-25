import { Type } from 'class-transformer';
import { IsArray, IsOptional, ValidateNested } from 'class-validator';

import { CreateCatalogProductDto } from './create-catalog-product.dto';
import { ServiceComponentInputDto } from './service-component-input.dto';

export class CreateCatalogServiceDto extends CreateCatalogProductDto {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceComponentInputDto)
  components?: ServiceComponentInputDto[];
}
